<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\StockOpname;
use App\Models\StockOpnameLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages physical Stock Opname sessions with per-line counted_at timestamped snapshots (PRD 19 §5).
 */
final class ManageStockOpnameAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function start(Tenant $tenant, Branch $branch, User $actor, ?string $notes = null, ?string $ipAddress = null): StockOpname
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $notes, $ipAddress): StockOpname {
            $opname = StockOpname::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'opname_number' => $this->numberGenerator->next($tenant->id, 'stock_opnames', 'opname_number', 'OPN'),
                'status' => 'IN_PROGRESS',
                'started_at' => now(),
                'notes' => $notes,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'STOCK_OPNAME_STARTED',
                targetType: 'stock_opname',
                targetId: $opname->id,
                auditMetadata: ['opname_number' => $opname->opname_number],
                ipAddress: $ipAddress,
            );

            return $opname->load(['branch', 'creator', 'lines.product']);
        });
    }

    /**
     * Records counted_at_snapshot_qty at the exact moment each SKU is physically counted.
     *
     * @param  list<array{product_id: string, counted_qty: float|int|string, counted_at?: string|null, notes?: string|null}>  $lines
     * @return array{ok: true, opname: StockOpname}|array{ok: false, status: int, error: string, message: string}
     */
    public function recordLines(Tenant $tenant, User $actor, StockOpname $opname, array $lines, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $opname, $lines, $ipAddress): array {
            $locked = StockOpname::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($opname->id);

            if (! $locked instanceof StockOpname || $locked->status !== 'IN_PROGRESS') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'OPNAME_NOT_EDITABLE',
                    'message' => 'Stock Opname lines can only be recorded while status is IN_PROGRESS.',
                ];
            }

            $productIds = array_values(array_unique(array_column($lines, 'product_id')));

            $stocksByProduct = BranchProductStock::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $locked->branch_id)
                ->whereIn('product_id', $productIds)
                ->get()
                ->keyBy('product_id');

            $existingByProduct = StockOpnameLine::query()
                ->where('tenant_id', $tenant->id)
                ->where('stock_opname_id', $locked->id)
                ->whereIn('product_id', $productIds)
                ->get()
                ->keyBy('product_id');

            foreach ($lines as $line) {
                $stock = $stocksByProduct->get($line['product_id']);

                $snapshotQty = $stock instanceof BranchProductStock ? (float) $stock->on_hand_qty : 0.0;
                $unitCost = $stock instanceof BranchProductStock ? (float) $stock->avg_unit_cost : 0.0;
                $countedQty = round((float) $line['counted_qty'], 4);
                $variance = round($countedQty - $snapshotQty, 4);
                $countedAt = isset($line['counted_at']) && $line['counted_at'] !== null
                    ? Carbon::parse($line['counted_at'])
                    : now();

                $existing = $existingByProduct->get($line['product_id']);

                $payload = [
                    'counted_at_snapshot_qty' => number_format($snapshotQty, 4, '.', ''),
                    'counted_qty' => number_format($countedQty, 4, '.', ''),
                    'adjustment_variance' => number_format($variance, 4, '.', ''),
                    'unit_cost_snapshot' => number_format($unitCost, 4, '.', ''),
                    'counted_at' => $countedAt,
                    'notes' => $line['notes'] ?? null,
                ];

                if ($existing instanceof StockOpnameLine) {
                    $existing->forceFill($payload)->save();
                } else {
                    $created = StockOpnameLine::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'stock_opname_id' => $locked->id,
                        'product_id' => $line['product_id'],
                        ...$payload,
                    ]);
                    $existingByProduct->put($line['product_id'], $created);
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'STOCK_OPNAME_LINES_RECORDED',
                targetType: 'stock_opname',
                targetId: $locked->id,
                auditMetadata: ['line_count' => count($lines)],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'opname' => $locked->fresh(['branch', 'creator', 'lines.product'])];
        });
    }

    /**
     * Submits an IN_PROGRESS Stock Opname into the multi-tier Approval Inbox.
     *
     * @return array{ok: true, opname: StockOpname, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, StockOpname $opname, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $opname, $ipAddress): array {
            $locked = StockOpname::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($opname->id);

            if (! $locked instanceof StockOpname || $locked->status !== 'IN_PROGRESS') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'OPNAME_NOT_SUBMITTABLE',
                    'message' => 'Only IN_PROGRESS stock opnames can be submitted for approval.',
                ];
            }

            $locked->load('lines');
            if ($locked->lines->isEmpty()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'OPNAME_EMPTY_LINES',
                    'message' => 'Record at least one counted SKU before submitting the stock opname.',
                ];
            }

            $totalAbsVarianceValue = $locked->lines->sum(
                static fn (StockOpnameLine $l): float => abs((float) $l->adjustment_variance * (float) $l->unit_cost_snapshot),
            );

            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'STOCK_OPNAME',
                'subject_id' => $locked->id,
                'subject_reference' => $locked->opname_number,
                'subject_summary' => sprintf(
                    'Stock Opname %s (%d SKUs, abs variance Rp %s)',
                    $locked->opname_number,
                    $locked->lines->count(),
                    number_format($totalAbsVarianceValue, 0, ',', '.'),
                ),
                'amount' => round($totalAbsVarianceValue, 2),
            ], $ipAddress);

            if (! $approval['ok']) {
                return $approval;
            }

            $locked->forceFill([
                'status' => 'PENDING_APPROVAL',
                'submitted_at' => now(),
            ])->save();

            return [
                'ok' => true,
                'opname' => $locked->fresh(['branch', 'creator', 'lines.product']),
                'approval_item' => $approval['item'],
            ];
        });
    }

    /**
     * Cancels an IN_PROGRESS Stock Opname while preserving document numbering and audit trail.
     *
     * @return array{ok: true, opname: StockOpname}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, StockOpname $opname, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $opname, $ipAddress): array {
            $locked = StockOpname::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($opname->id);

            if (! $locked instanceof StockOpname) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'OPNAME_NOT_FOUND',
                    'message' => 'Stock opname not found.',
                ];
            }

            if ($locked->status !== 'IN_PROGRESS') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'OPNAME_NOT_CANCELLABLE',
                    'message' => 'Only IN_PROGRESS stock opnames can be cancelled.',
                ];
            }

            $locked->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'STOCK_OPNAME_CANCELLED',
                targetType: 'stock_opname',
                targetId: $locked->id,
                auditMetadata: ['opname_number' => $locked->opname_number],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'opname' => $locked->fresh(['branch', 'creator', 'lines.product']),
            ];
        });
    }
}
