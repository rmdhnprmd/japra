<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\DeliveryOrder;
use App\Models\DeliveryOrderLine;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use App\Services\Warehouse\BatchAllocationService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Dispatches Outbound Delivery Orders against confirmed Sales Orders (PRD 03 §6.4.1 & PRD 19 §6.3):
 * - Enforces Anti-Self-Dispatch SoD (SOD_SELF_APPROVAL)
 * - Detects Out-of-Stock Conflict vs POS offline depletion (409 OUT_OF_STOCK_CONFLICT / PARTIAL_DELIVERY / HOLD_ORDER)
 * - Releases committed_qty, posts SALES_DO stock movements, and posts balanced COGS GL (5101 -> 1130)
 */
final class DispatchDeliveryOrderAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, delivery_order: DeliveryOrder, cogs_total: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, conflicts?: list<array<string, mixed>>}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $resolutionMode = strtoupper((string) ($data['resolution_mode'] ?? 'NORMAL'));
        $cogsTotal = 0.0;

        try {
            $result = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $data,
                $resolutionMode,
                $idempotencyKey,
                $ipAddress,
                &$cogsTotal,
            ): array {
                $so = SalesOrder::query()
                    ->with(['lines.product', 'customer'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($data['sales_order_id']);

                if (! $so instanceof SalesOrder) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'];
                }

                if ($so->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->branchContextMismatch($branch->id, $so->branch_id),
                    ];
                }

                if (! in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'SO_NOT_DISPATCHABLE',
                        'message' => "Sales Order {$so->so_number} must be CONFIRMED, PARTIALLY_DELIVERED, INVOICED, PARTIALLY_PAID, or PAID before dispatch (current: {$so->status}).",
                    ];
                }

                // Anti-Self-Dispatch SoD (dual-role Sales + Warehouse cannot dispatch own SO)
                if ($so->created_by === $actor->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->selfApprovalGuard($so->created_by, $actor->id),
                    ];
                }

                $requestedMap = $this->buildRequestedLineMap($so, $data['lines'] ?? null);
                if ($requestedMap === []) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'NO_DELIVERABLE_LINES',
                        'message' => 'All lines on this Sales Order have already been delivered or no valid quantities were provided.',
                    ];
                }

                $conflicts = [];
                $plan = [];

                foreach ($requestedMap as $entry) {
                    /** @var SalesOrderLine $soLine */
                    $soLine = $entry['line'];
                    $reqQty = $entry['qty'];
                    $conversion = (float) $soLine->conversion_to_base;
                    $reqBaseQty = round($reqQty * $conversion, 4);
                    $stock = $this->valuation->lockOrCreateStock($tenant->id, $branch->id, $soLine->product_id);
                    $onHandBase = max(0.0, round((float) $stock->on_hand_qty, 4));

                    if ($onHandBase + 0.0001 < $reqBaseQty) {
                        $maxUomQty = $conversion > 0 ? floor(($onHandBase / $conversion) * 10000) / 10000 : $onHandBase;
                        $conflicts[] = [
                            'sales_order_line_id' => $soLine->id,
                            'product_id' => $soLine->product_id,
                            'sku' => $soLine->product?->sku,
                            'requested_qty' => $reqQty,
                            'available_on_hand_qty' => $maxUomQty,
                        ];
                    }

                    $plan[] = [
                        'line' => $soLine,
                        'req_qty' => $reqQty,
                        'on_hand_base' => $onHandBase,
                        'stock' => $stock,
                        'batch_id' => $entry['batch_id'],
                        'bin_id' => $entry['bin_id'],
                    ];
                }

                if ($conflicts !== [] && $resolutionMode === 'NORMAL') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'OUT_OF_STOCK_CONFLICT',
                        'message' => 'Physical on-hand stock is below requested delivery quantity (possible concurrent POS offline sale). Choose PARTIAL_DELIVERY or HOLD_ORDER.',
                        'conflicts' => $conflicts,
                    ];
                }

                if ($conflicts !== [] && $resolutionMode === 'HOLD_ORDER') {
                    $holdDo = $this->createHoldDeliveryOrder($tenant, $branch, $so, $plan, $data, $idempotencyKey);
                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        eventType: 'DELIVERY_ORDER_OOS_HOLD',
                        targetType: 'delivery_order',
                        targetId: $holdDo->id,
                        auditMetadata: ['so_number' => $so->so_number, 'do_number' => $holdDo->do_number, 'conflicts' => $conflicts],
                        ipAddress: $ipAddress,
                    );

                    return ['ok' => true, 'delivery_order' => $holdDo->load(['branch', 'salesOrder.customer', 'lines.product']), 'cogs_total' => 0.0];
                }

                $do = DeliveryOrder::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'sales_order_id' => $so->id,
                    'do_number' => $this->numberGenerator->next($tenant->id, 'delivery_orders', 'do_number', 'DO'),
                    'status' => $conflicts !== [] ? 'PARTIAL' : 'DISPATCHED',
                    'courier_name' => $data['courier_name'] ?? null,
                    'tracking_number' => $data['tracking_number'] ?? null,
                    'notes' => $data['notes'] ?? null,
                    'dispatched_by' => $actor->id,
                    'dispatched_at' => now(),
                    'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                    'is_sample_data' => false,
                ]);

                $anyDispatched = false;
                foreach ($plan as $row) {
                    /** @var SalesOrderLine $soLine */
                    $soLine = $row['line'];
                    $reqQty = $row['req_qty'];
                    $conversion = (float) $soLine->conversion_to_base;
                    $maxDeliverableUom = $conversion > 0 ? floor(($row['on_hand_base'] / $conversion) * 10000) / 10000 : 0.0;
                    $dispatchQty = $conflicts !== [] ? min($reqQty, max(0.0, $maxDeliverableUom)) : $reqQty;
                    $backorderQty = max(0.0, round($reqQty - $dispatchQty, 4));
                    $baseDispatchQty = round($dispatchQty * $conversion, 4);
                    $unitCost = (float) $row['stock']->avg_unit_cost;
                    $preferredBatchId = $row['batch_id'];
                    $preferredBinId = $row['bin_id'];
                    $lineBatchId = $preferredBatchId;
                    $lineBinId = $preferredBinId;
                    $batchAllocations = null;
                    $allocationStrategy = strtoupper((string) ($data['allocation_strategy'] ?? 'FEFO'));

                    if ($baseDispatchQty > 0.0) {
                        $anyDispatched = true;
                        $product = $soLine->product;
                        $usesBatch = ($product instanceof Product && ($product->track_batches || $product->track_batch_expiry))
                            || $preferredBatchId !== null;

                        if ($usesBatch) {
                            $allocs = $this->batchAllocation->allocateForTransaction(
                                tenantId: $tenant->id,
                                branchId: $branch->id,
                                productId: $soLine->product_id,
                                qty: $baseDispatchQty,
                                referenceType: 'DELIVERY_ORDER',
                                referenceId: $do->id,
                                actorId: $actor->id,
                                strategy: $allocationStrategy,
                                preferredBatchId: $preferredBatchId,
                                preferredBinId: $preferredBinId,
                                excludeExpired: true,
                                allowShortfall: false,
                                notes: "Dispatched via {$do->do_number}",
                            );
                            $batchAllocations = $allocs;
                            $lineBatchId = $allocs[0]['batch_id'] ?? $preferredBatchId;
                            $lineBinId = $allocs[0]['bin_id'] ?? $preferredBinId;

                            $lineTotalCost = 0.0;
                            $freshStock = $row['stock'];
                            foreach ($allocs as $alloc) {
                                $out = $this->valuation->recordOutbound(
                                    tenantId: $tenant->id,
                                    branchId: $branch->id,
                                    productId: $soLine->product_id,
                                    outQty: $alloc['qty'],
                                    movementType: 'SALES_DO',
                                    referenceType: 'DELIVERY_ORDER',
                                    referenceId: $do->id,
                                    allowNegative: false,
                                    batchId: $alloc['batch_id'],
                                    binId: $alloc['bin_id'],
                                );
                                $lineTotalCost += $out['total_cost'];
                                $freshStock = $out['stock'];
                            }
                            $unitCost = round($lineTotalCost / $baseDispatchQty, 4);
                            $cogsTotal += $lineTotalCost;
                        } else {
                            if ($lineBinId !== null) {
                                $this->batchAllocation->assertValidBranchBin($tenant->id, $branch->id, $lineBinId);
                            }
                            $out = $this->valuation->recordOutbound(
                                tenantId: $tenant->id,
                                branchId: $branch->id,
                                productId: $soLine->product_id,
                                outQty: $baseDispatchQty,
                                movementType: 'SALES_DO',
                                referenceType: 'DELIVERY_ORDER',
                                referenceId: $do->id,
                                allowNegative: false,
                                batchId: null,
                                binId: $lineBinId,
                            );
                            $unitCost = $out['unit_cost'];
                            $cogsTotal += $out['total_cost'];
                            $freshStock = $out['stock'];
                        }

                        $newCommitted = max(0.0, round((float) $freshStock->committed_qty - $baseDispatchQty, 4));
                        $freshStock->forceFill(['committed_qty' => number_format($newCommitted, 4, '.', '')])->save();

                        $soLine->forceFill([
                            'delivered_qty' => number_format(round((float) $soLine->delivered_qty + $dispatchQty, 4), 4, '.', ''),
                        ])->save();
                    }

                    DeliveryOrderLine::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'delivery_order_id' => $do->id,
                        'sales_order_line_id' => $soLine->id,
                        'product_id' => $soLine->product_id,
                        'batch_id' => $lineBatchId,
                        'bin_id' => $lineBinId,
                        'batch_allocations_json' => $batchAllocations,
                        'uom_name' => $soLine->uom_name,
                        'conversion_to_base' => $soLine->conversion_to_base,
                        'requested_qty' => number_format($reqQty, 4, '.', ''),
                        'dispatched_qty' => number_format($dispatchQty, 4, '.', ''),
                        'backorder_qty' => number_format($backorderQty, 4, '.', ''),
                        'unit_cost_snapshot' => number_format($unitCost, 4, '.', ''),
                        'is_sample_data' => false,
                    ]);
                }

                if (! $anyDispatched) {
                    throw new \DomainException('No physical stock available for partial delivery. Hold the order instead.');
                }

                $so->load('lines');
                $allDelivered = $so->lines->every(
                    static fn (SalesOrderLine $l): bool => ((float) $l->delivered_qty + 0.0001) >= (float) $l->ordered_qty,
                );
                if (! in_array($so->status, ['INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
                    $so->forceFill(['status' => $allDelivered ? 'DELIVERED' : 'PARTIALLY_DELIVERED'])->save();
                }

                if ($cogsTotal >= 0.0001) {
                    $amount = round($cogsTotal, 4);
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'SALES_DO',
                        sourceId: $do->id,
                        description: "Outbound Delivery Order {$do->do_number} for {$so->so_number}",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::COGS, 'debit' => $amount, 'memo' => "COGS {$do->do_number}"],
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $amount, 'memo' => "Inventory out {$do->do_number}"],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'DELIVERY_ORDER_DISPATCHED',
                    targetType: 'delivery_order',
                    targetId: $do->id,
                    auditMetadata: ['do_number' => $do->do_number, 'so_number' => $so->so_number, 'cogs_total' => round($cogsTotal, 4)],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'delivery_order' => $do->load(['branch', 'salesOrder.customer', 'dispatcher', 'lines.product', 'lines.batch', 'lines.bin']),
                    'cogs_total' => round($cogsTotal, 4),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_WAREHOUSE_BIN', 'message' => $e->getMessage()];
        } catch (\DomainException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'OOS_NO_STOCK_AVAILABLE', 'message' => $e->getMessage()];
        }

        return $result;
    }

    /**
     * @param  list<array{sales_order_line_id: string, qty: float|int|string, batch_id?: ?string, bin_id?: ?string}>|null  $requestedLines
     * @return list<array{line: SalesOrderLine, qty: float, batch_id: ?string, bin_id: ?string}>
     */
    private function buildRequestedLineMap(SalesOrder $so, ?array $requestedLines): array
    {
        $byId = $so->lines->keyBy('id')->all();
        $result = [];

        if ($requestedLines === null) {
            foreach ($so->lines as $line) {
                $remaining = round((float) $line->ordered_qty - (float) $line->delivered_qty, 4);
                if ($remaining > 0.0) {
                    $result[] = ['line' => $line, 'qty' => $remaining, 'batch_id' => null, 'bin_id' => null];
                }
            }

            return $result;
        }

        $aggregated = [];
        $metaByLine = [];
        foreach ($requestedLines as $row) {
            $lineId = (string) $row['sales_order_line_id'];
            $aggregated[$lineId] = round(($aggregated[$lineId] ?? 0.0) + (float) $row['qty'], 4);
            $metaByLine[$lineId] = [
                'batch_id' => isset($row['batch_id']) && $row['batch_id'] !== '' ? (string) $row['batch_id'] : null,
                'bin_id' => isset($row['bin_id']) && $row['bin_id'] !== '' ? (string) $row['bin_id'] : null,
            ];
        }

        foreach ($aggregated as $lineId => $requestedQty) {
            $line = $byId[$lineId] ?? null;
            if (! $line instanceof SalesOrderLine) {
                continue;
            }
            $remaining = round((float) $line->ordered_qty - (float) $line->delivered_qty, 4);
            $qty = min($remaining, $requestedQty);
            if ($qty > 0.0) {
                $result[] = [
                    'line' => $line,
                    'qty' => $qty,
                    'batch_id' => $metaByLine[$lineId]['batch_id'] ?? null,
                    'bin_id' => $metaByLine[$lineId]['bin_id'] ?? null,
                ];
            }
        }

        return $result;
    }

    /**
     * @param  list<array{line: SalesOrderLine, req_qty: float, on_hand_base: float}>  $plan
     * @param  array<string, mixed>  $data
     */
    private function createHoldDeliveryOrder(
        Tenant $tenant,
        Branch $branch,
        SalesOrder $so,
        array $plan,
        array $data,
        ?string $idempotencyKey,
    ): DeliveryOrder {
        $do = DeliveryOrder::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'sales_order_id' => $so->id,
            'do_number' => $this->numberGenerator->next($tenant->id, 'delivery_orders', 'do_number', 'DO'),
            'status' => 'HOLD_OOS_CONFLICT',
            'courier_name' => $data['courier_name'] ?? null,
            'tracking_number' => $data['tracking_number'] ?? null,
            'notes' => $data['notes'] ?? 'Held due to Out-of-Stock conflict',
            'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
            'is_sample_data' => false,
        ]);

        foreach ($plan as $row) {
            /** @var SalesOrderLine $soLine */
            $soLine = $row['line'];
            DeliveryOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'delivery_order_id' => $do->id,
                'sales_order_line_id' => $soLine->id,
                'product_id' => $soLine->product_id,
                'uom_name' => $soLine->uom_name,
                'conversion_to_base' => $soLine->conversion_to_base,
                'requested_qty' => number_format($row['req_qty'], 4, '.', ''),
                'dispatched_qty' => '0.0000',
                'backorder_qty' => number_format($row['req_qty'], 4, '.', ''),
                'unit_cost_snapshot' => '0.0000',
                'is_sample_data' => false,
            ]);
        }

        return $do;
    }
}
