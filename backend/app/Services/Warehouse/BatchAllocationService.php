<?php

declare(strict_types=1);

namespace App\Services\Warehouse;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * FEFO (First Expired, First Out) and FIFO (First In, First Out) batch allocation engine.
 */
final class BatchAllocationService
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function allocate(Tenant $tenant, User $actor, array $data): array
    {
        $branchId = (string) $data['branch_id'];
        $productId = (string) $data['product_id'];
        $requestedQty = round((float) $data['qty'], 4);
        $strategy = strtoupper((string) ($data['strategy'] ?? 'FEFO'));
        $dryRun = (bool) ($data['dry_run'] ?? false);
        $excludeExpired = (bool) ($data['exclude_expired'] ?? true);
        $referenceType = isset($data['reference_type']) ? (string) $data['reference_type'] : 'MANUAL';
        $referenceId = isset($data['reference_id']) && $data['reference_id'] !== '' ? (string) $data['reference_id'] : null;
        $notes = isset($data['notes']) ? (string) $data['notes'] : null;

        return DB::transaction(function () use (
            $tenant,
            $actor,
            $branchId,
            $productId,
            $requestedQty,
            $strategy,
            $dryRun,
            $excludeExpired,
            $referenceType,
            $referenceId,
            $notes,
        ): array {
            $query = DB::table('inventory_batches as b')
                ->where('b.tenant_id', $tenant->id)
                ->where('b.branch_id', $branchId)
                ->where('b.product_id', $productId)
                ->where('b.status', 'ACTIVE')
                ->whereRaw('(b.qty_on_hand - b.qty_reserved) > 0');

            if ($excludeExpired) {
                $query->where(static function ($q): void {
                    $q->whereNull('b.expiry_date')
                        ->orWhere('b.expiry_date', '>=', now()->toDateString());
                });
            }

            if ($strategy === 'FIFO') {
                $query->orderBy('b.received_at', 'asc')
                    ->orderByRaw('b.expiry_date ASC NULLS LAST')
                    ->orderBy('b.id', 'asc');
            } else {
                // Default FEFO: earliest expiry date first, non-expiring batches last
                $query->orderByRaw('b.expiry_date ASC NULLS LAST')
                    ->orderBy('b.received_at', 'asc')
                    ->orderBy('b.id', 'asc');
            }

            if (! $dryRun) {
                $query->lockForUpdate();
            }

            $candidates = $query->select([
                'b.id',
                'b.batch_number',
                'b.bin_id',
                'b.expiry_date',
                'b.received_at',
                'b.qty_on_hand',
                'b.qty_reserved',
                'b.unit_cost',
            ])->get();

            $binIds = $candidates->pluck('bin_id')->filter()->unique()->values()->all();
            $binCodes = $binIds === []
                ? []
                : DB::table('warehouse_bins')
                    ->where('tenant_id', $tenant->id)
                    ->whereIn('id', $binIds)
                    ->pluck('bin_code', 'id')
                    ->all();

            $remaining = $requestedQty;
            $allocations = [];
            $totalAvailable = 0.0;

            foreach ($candidates as $batch) {
                $available = round((float) $batch->qty_on_hand - (float) $batch->qty_reserved, 4);
                if ($available <= 0) {
                    continue;
                }
                $totalAvailable += $available;

                if ($remaining <= 0) {
                    continue;
                }

                $take = round(min($available, $remaining), 4);
                $newOnHand = round((float) $batch->qty_on_hand - $take, 4);

                $allocations[] = [
                    'batch_id' => (string) $batch->id,
                    'batch_number' => (string) $batch->batch_number,
                    'bin_id' => $batch->bin_id ? (string) $batch->bin_id : null,
                    'bin_code' => $batch->bin_id && isset($binCodes[$batch->bin_id]) ? (string) $binCodes[$batch->bin_id] : null,
                    'expiry_date' => $batch->expiry_date,
                    'received_at' => $batch->received_at,
                    'allocated_qty' => number_format($take, 4, '.', ''),
                    'remaining_on_hand' => number_format($newOnHand, 4, '.', ''),
                    'unit_cost' => number_format((float) $batch->unit_cost, 4, '.', ''),
                ];

                $remaining = round($remaining - $take, 4);
            }

            if ($remaining > 0.00001) {
                return [
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'error' => 'INSUFFICIENT_BATCH_STOCK',
                        'message' => 'Insufficient eligible batch stock for allocation.',
                        'strategy' => $strategy,
                        'requested_qty' => number_format($requestedQty, 4, '.', ''),
                        'available_qty' => number_format($totalAvailable, 4, '.', ''),
                        'shortfall_qty' => number_format($remaining, 4, '.', ''),
                        'allocations' => $allocations,
                    ],
                ];
            }

            if (! $dryRun) {
                $now = now();
                foreach ($allocations as $line) {
                    $newQty = (float) $line['remaining_on_hand'];
                    $newStatus = $newQty <= 0.00001 ? 'DEPLETED' : 'ACTIVE';

                    DB::table('inventory_batches')
                        ->where('tenant_id', $tenant->id)
                        ->where('id', $line['batch_id'])
                        ->update([
                            'qty_on_hand' => $newQty,
                            'status' => $newStatus,
                            'updated_at' => $now,
                        ]);

                    DB::table('inventory_batch_movements')->insert([
                        'id' => (string) Str::uuid7(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branchId,
                        'batch_id' => $line['batch_id'],
                        'product_id' => $productId,
                        'movement_type' => 'OUT',
                        'allocation_strategy' => $strategy,
                        'from_bin_id' => $line['bin_id'],
                        'to_bin_id' => null,
                        'qty_delta' => -((float) $line['allocated_qty']),
                        'balance_after' => $newQty,
                        'reference_type' => $referenceType,
                        'reference_id' => $referenceId,
                        'notes' => $notes,
                        'created_by' => $actor->id,
                        'is_sample_data' => false,
                        'created_at' => $now,
                    ]);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branchId,
                    actorId: $actor->id,
                    eventType: 'WAREHOUSE_BATCH_ALLOCATED',
                    targetType: 'PRODUCT',
                    targetId: $productId,
                    auditMetadata: [
                        'strategy' => $strategy,
                        'qty' => $requestedQty,
                        'batch_count' => count($allocations),
                    ],
                );
            }

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'strategy' => $strategy,
                    'dry_run' => $dryRun,
                    'requested_qty' => number_format($requestedQty, 4, '.', ''),
                    'allocations' => $allocations,
                ],
            ];
        });
    }
}
