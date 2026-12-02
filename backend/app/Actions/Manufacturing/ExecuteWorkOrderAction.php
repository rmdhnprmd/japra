<?php

declare(strict_types=1);

namespace App\Actions\Manufacturing;

use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Manufacturing\ManufacturingCostingService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Executes Work Order shop-floor operations: raw material consumption and finished goods receipt.
 */
final class ExecuteWorkOrderAction
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly ManufacturingCostingService $costing,
        private readonly ManageWorkOrderAction $workOrderQuery,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array{lines: list<array{component_product_id: string, qty: float|int|string}>}  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function consumeMaterials(Tenant $tenant, User $actor, string $woId, array $data): array
    {
        $wo = DB::table('manufacturing_work_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $woId)
            ->first();

        if ($wo === null) {
            return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'WORK_ORDER_NOT_FOUND']];
        }

        if (! in_array($wo->status, ['RELEASED', 'IN_PROGRESS'], true)) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'INVALID_WO_STATUS', 'message' => 'Materials can only be consumed for RELEASED or IN_PROGRESS work orders.'],
            ];
        }

        try {
            $result = DB::transaction(function () use ($tenant, $actor, $wo, $data): array {
                $batchMaterialCost = 0.0;
                $consumptionRows = [];

                foreach ($data['lines'] as $line) {
                    $qty = round((float) $line['qty'], 4);
                    $outbound = $this->valuation->recordOutbound(
                        tenantId: $tenant->id,
                        branchId: (string) $wo->branch_id,
                        productId: (string) $line['component_product_id'],
                        outQty: $qty,
                        movementType: 'MFG_ISSUE',
                        referenceType: 'WORK_ORDER',
                        referenceId: (string) $wo->id,
                    );

                    $batchMaterialCost = round($batchMaterialCost + $outbound['total_cost'], 4);
                    $consumptionRows[] = [
                        'id' => Uuid::v7()->toRfc4122(),
                        'component_product_id' => (string) $line['component_product_id'],
                        'qty_consumed' => $qty,
                        'unit_cost' => $outbound['unit_cost'],
                        'total_cost' => $outbound['total_cost'],
                        'stock_movement_id' => $outbound['movement']->id,
                    ];
                }

                $journal = $this->costing->postMaterialIssue(
                    tenantId: $tenant->id,
                    branchId: (string) $wo->branch_id,
                    actorId: $actor->id,
                    workOrderId: (string) $wo->id,
                    woNumber: (string) $wo->wo_number,
                    totalMaterialCost: $batchMaterialCost,
                );

                foreach ($consumptionRows as $row) {
                    DB::table('manufacturing_wo_consumptions')->insert([
                        'id' => $row['id'],
                        'tenant_id' => $tenant->id,
                        'branch_id' => $wo->branch_id,
                        'work_order_id' => $wo->id,
                        'component_product_id' => $row['component_product_id'],
                        'qty_consumed' => number_format($row['qty_consumed'], 4, '.', ''),
                        'unit_cost' => number_format($row['unit_cost'], 4, '.', ''),
                        'total_cost' => number_format($row['total_cost'], 4, '.', ''),
                        'stock_movement_id' => $row['stock_movement_id'],
                        'journal_entry_id' => $journal?->id,
                        'consumed_by' => $actor->id,
                        'consumed_at' => now(),
                        'is_sample_data' => false,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                DB::table('manufacturing_work_orders')
                    ->where('tenant_id', $tenant->id)
                    ->where('id', $wo->id)
                    ->update([
                        'status' => 'IN_PROGRESS',
                        'started_at' => $wo->started_at ?? now(),
                        'total_material_cost' => number_format(round((float) $wo->total_material_cost + $batchMaterialCost, 4), 4, '.', ''),
                        'updated_at' => now(),
                    ]);

                return [
                    'material_cost' => $batchMaterialCost,
                    'journal_entry_id' => $journal?->id,
                ];
            });
        } catch (\DomainException $e) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'INSUFFICIENT_RAW_MATERIAL', 'message' => $e->getMessage()],
            ];
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $wo->branch_id,
            actorId: $actor->id,
            eventType: 'MFG_WO_MATERIAL_CONSUMED',
            targetType: 'MANUFACTURING_WORK_ORDER',
            targetId: (string) $wo->id,
            auditMetadata: ['wo_number' => $wo->wo_number, 'material_cost' => $result['material_cost']],
        );

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'journal_entry_id' => $result['journal_entry_id'],
                'work_order' => $this->workOrderQuery->show($tenant, (string) $wo->id),
            ],
        ];
    }

    /**
     * @param  array{good_qty: float|int|string, scrap_qty?: float|int|string, overhead_cost?: float|int|string, labor_cost?: float|int|string, complete_work_order?: bool}  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function receiveOutput(Tenant $tenant, User $actor, string $woId, array $data): array
    {
        $wo = DB::table('manufacturing_work_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $woId)
            ->first();

        if ($wo === null) {
            return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'WORK_ORDER_NOT_FOUND']];
        }

        if (! in_array($wo->status, ['RELEASED', 'IN_PROGRESS'], true)) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'INVALID_WO_STATUS', 'message' => 'Outputs can only be received for RELEASED or IN_PROGRESS work orders.'],
            ];
        }

        $goodQty = round((float) $data['good_qty'], 4);
        $scrapQty = round((float) ($data['scrap_qty'] ?? 0), 4);
        if (($goodQty + $scrapQty) <= 0.0) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'ZERO_OUTPUT_QTY', 'message' => 'Good quantity or scrap quantity must be greater than zero.'],
            ];
        }

        $bom = DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('id', $wo->bom_id)
            ->first();

        $outputRatio = ($goodQty + $scrapQty) / max((float) ($bom->output_qty ?? 1), 0.0001);
        $overheadCost = array_key_exists('overhead_cost', $data) && $data['overhead_cost'] !== null
            ? round((float) $data['overhead_cost'], 4)
            : round((float) ($bom->standard_overhead_cost ?? 0) * $outputRatio, 4);
        $laborCost = array_key_exists('labor_cost', $data) && $data['labor_cost'] !== null
            ? round((float) $data['labor_cost'], 4)
            : round((float) ($bom->standard_labor_cost ?? 0) * $outputRatio, 4);

        $result = DB::transaction(function () use ($tenant, $actor, $wo, $goodQty, $scrapQty, $overheadCost, $laborCost, $data): array {
            $alreadyAllocatedMaterial = round(
                max(0.0, (float) $wo->total_fg_cost + (float) $wo->total_scrap_cost - (float) $wo->total_overhead_cost - (float) $wo->total_labor_cost),
                4
            );
            $remainingWip = round(max(0.0, (float) $wo->total_material_cost - $alreadyAllocatedMaterial), 4);

            $newCompletedQty = round((float) $wo->completed_qty + $goodQty, 4);
            $newScrapQty = round((float) $wo->scrap_qty + $scrapQty, 4);
            $completeNow = (bool) ($data['complete_work_order'] ?? false) || $newCompletedQty >= (float) $wo->planned_qty;

            if ($completeNow) {
                $wipReleased = $remainingWip;
            } else {
                $remainingPlanned = max(0.0001, (float) $wo->planned_qty - (float) $wo->completed_qty);
                $share = min(1.0, ($goodQty + $scrapQty) / $remainingPlanned);
                $wipReleased = round($remainingWip * $share, 4);
            }

            $totalProductionCost = round($wipReleased + $overheadCost + $laborCost, 4);
            $scrapCost = $scrapQty > 0.0
                ? round($totalProductionCost * ($scrapQty / ($goodQty + $scrapQty)), 4)
                : 0.0;
            $fgTotalCost = round(max(0.0, $totalProductionCost - $scrapCost), 4);
            $unitCost = $goodQty > 0.0 ? round($fgTotalCost / $goodQty, 4) : 0.0;

            $movementId = null;
            if ($goodQty > 0.0) {
                $inbound = $this->valuation->recordInbound(
                    tenantId: $tenant->id,
                    branchId: (string) $wo->branch_id,
                    productId: (string) $wo->finished_product_id,
                    inQty: $goodQty,
                    inUnitCost: $unitCost,
                    movementType: 'MFG_FG',
                    referenceType: 'WORK_ORDER',
                    referenceId: (string) $wo->id,
                );
                $movementId = $inbound['movement']->id;
            }

            $journal = $this->costing->postFinishedGoodsReceipt(
                tenantId: $tenant->id,
                branchId: (string) $wo->branch_id,
                actorId: $actor->id,
                workOrderId: (string) $wo->id,
                woNumber: (string) $wo->wo_number,
                wipReleased: $wipReleased,
                overheadCost: $overheadCost,
                laborCost: $laborCost,
                fgTotalCost: $fgTotalCost,
                scrapCost: $scrapCost,
            );

            DB::table('manufacturing_wo_outputs')->insert([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $wo->branch_id,
                'work_order_id' => $wo->id,
                'finished_product_id' => $wo->finished_product_id,
                'good_qty' => number_format($goodQty, 4, '.', ''),
                'scrap_qty' => number_format($scrapQty, 4, '.', ''),
                'unit_cost' => number_format($unitCost, 4, '.', ''),
                'fg_total_cost' => number_format($fgTotalCost, 4, '.', ''),
                'scrap_cost' => number_format($scrapCost, 4, '.', ''),
                'overhead_cost' => number_format($overheadCost, 4, '.', ''),
                'labor_cost' => number_format($laborCost, 4, '.', ''),
                'stock_movement_id' => $movementId,
                'journal_entry_id' => $journal?->id,
                'received_by' => $actor->id,
                'received_at' => now(),
                'is_sample_data' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('manufacturing_work_orders')
                ->where('tenant_id', $tenant->id)
                ->where('id', $wo->id)
                ->update([
                    'status' => $completeNow ? 'COMPLETED' : 'IN_PROGRESS',
                    'started_at' => $wo->started_at ?? now(),
                    'completed_at' => $completeNow ? now() : null,
                    'completed_by' => $completeNow ? $actor->id : null,
                    'completed_qty' => number_format($newCompletedQty, 4, '.', ''),
                    'scrap_qty' => number_format($newScrapQty, 4, '.', ''),
                    'total_overhead_cost' => number_format(round((float) $wo->total_overhead_cost + $overheadCost, 4), 4, '.', ''),
                    'total_labor_cost' => number_format(round((float) $wo->total_labor_cost + $laborCost, 4), 4, '.', ''),
                    'total_scrap_cost' => number_format(round((float) $wo->total_scrap_cost + $scrapCost, 4), 4, '.', ''),
                    'total_fg_cost' => number_format(round((float) $wo->total_fg_cost + $fgTotalCost, 4), 4, '.', ''),
                    'updated_at' => now(),
                ]);

            return [
                'journal_entry_id' => $journal?->id,
                'unit_cost' => $unitCost,
                'fg_total_cost' => $fgTotalCost,
                'scrap_cost' => $scrapCost,
            ];
        });

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $wo->branch_id,
            actorId: $actor->id,
            eventType: 'MFG_WO_OUTPUT_RECEIVED',
            targetType: 'MANUFACTURING_WORK_ORDER',
            targetId: (string) $wo->id,
            auditMetadata: [
                'wo_number' => $wo->wo_number,
                'good_qty' => $goodQty,
                'scrap_qty' => $scrapQty,
                'fg_total_cost' => $result['fg_total_cost'],
                'scrap_cost' => $result['scrap_cost'],
            ],
        );

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'journal_entry_id' => $result['journal_entry_id'],
                'unit_cost' => $result['unit_cost'],
                'work_order' => $this->workOrderQuery->show($tenant, (string) $wo->id),
            ],
        ];
    }
}
