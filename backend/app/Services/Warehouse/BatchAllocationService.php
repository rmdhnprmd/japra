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

    /**
     * Validates an active bin in the given branch (throws InvalidArgumentException if invalid).
     */
    public function assertValidBranchBin(string $tenantId, string $branchId, string $binId): void
    {
        $exists = DB::table('warehouse_bins')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('id', $binId)
            ->where('is_active', true)
            ->exists();

        if (! $exists) {
            throw new \InvalidArgumentException('Target warehouse bin does not exist or is inactive in this branch.');
        }
    }

    /**
     * Receives inbound quantity into a batch (creating or topping up `inventory_batches`)
     * and records an `IN` row in `inventory_batch_movements`. Must be called inside a DB transaction.
     *
     * @return array{batch_id: string, batch_number: string, bin_id: ?string}
     */
    public function receiveIntoBatch(
        string $tenantId,
        string $branchId,
        string $productId,
        float $qty,
        float $unitCost,
        string $batchNumber,
        ?string $expiryDate,
        ?string $binId,
        string $sourceType,
        string $sourceId,
        ?string $actorId = null,
        ?string $notes = null,
    ): array {
        $normalizedBatch = strtoupper(trim($batchNumber));
        if ($normalizedBatch === '') {
            throw new \InvalidArgumentException('Batch number cannot be empty.');
        }
        if ($qty <= 0.0) {
            throw new \InvalidArgumentException('Batch receive quantity must be positive.');
        }

        if ($binId !== null && $binId !== '') {
            $this->assertValidBranchBin($tenantId, $branchId, $binId);
        } else {
            $binId = null;
        }

        $now = now();
        $existing = DB::table('inventory_batches')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('product_id', $productId)
            ->where('batch_number', $normalizedBatch)
            ->lockForUpdate()
            ->first();

        if ($existing !== null) {
            $batchId = (string) $existing->id;
            $newOnHand = round((float) $existing->qty_on_hand + $qty, 4);
            $newInitial = round((float) $existing->qty_initial + $qty, 4);
            DB::table('inventory_batches')
                ->where('id', $batchId)
                ->update([
                    'qty_initial' => $newInitial,
                    'qty_on_hand' => $newOnHand,
                    'bin_id' => $binId ?? $existing->bin_id,
                    'expiry_date' => $expiryDate ?? $existing->expiry_date,
                    'status' => $existing->status === 'DEPLETED' ? 'ACTIVE' : $existing->status,
                    'updated_at' => $now,
                ]);
            $balanceAfter = $newOnHand;
            $effectiveBinId = $binId ?? ($existing->bin_id ? (string) $existing->bin_id : null);
        } else {
            $batchId = (string) Str::uuid7();
            $balanceAfter = round($qty, 4);
            $effectiveBinId = $binId;
            $validSource = in_array($sourceType, ['GRN', 'MFG_FG', 'TRANSFER_IN', 'MANUAL'], true) ? $sourceType : 'MANUAL';

            DB::table('inventory_batches')->insert([
                'id' => $batchId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'product_id' => $productId,
                'bin_id' => $effectiveBinId,
                'batch_number' => $normalizedBatch,
                'manufactured_date' => null,
                'expiry_date' => $expiryDate,
                'received_at' => $now,
                'qty_initial' => $balanceAfter,
                'qty_on_hand' => $balanceAfter,
                'qty_reserved' => 0,
                'unit_cost' => round(max(0.0, $unitCost), 4),
                'status' => 'ACTIVE',
                'source_type' => $validSource,
                'source_id' => $sourceId,
                'notes' => $notes,
                'is_sample_data' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        DB::table('inventory_batch_movements')->insert([
            'id' => (string) Str::uuid7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'batch_id' => $batchId,
            'product_id' => $productId,
            'movement_type' => 'IN',
            'allocation_strategy' => 'MANUAL',
            'from_bin_id' => null,
            'to_bin_id' => $effectiveBinId,
            'qty_delta' => round($qty, 4),
            'balance_after' => $balanceAfter,
            'reference_type' => $sourceType,
            'reference_id' => $sourceId,
            'notes' => $notes,
            'created_by' => $actorId,
            'is_sample_data' => false,
            'created_at' => $now,
        ]);

        return [
            'batch_id' => $batchId,
            'batch_number' => $normalizedBatch,
            'bin_id' => $effectiveBinId,
        ];
    }

    /**
     * Reverses an inbound batch receipt (e.g. ReverseGrnAction). Must be called inside a DB transaction.
     */
    public function reverseBatchInbound(
        string $tenantId,
        string $branchId,
        string $productId,
        string $batchId,
        float $qty,
        string $referenceType,
        string $referenceId,
        ?string $actorId = null,
        ?string $notes = null,
    ): void {
        $batch = DB::table('inventory_batches')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('product_id', $productId)
            ->where('id', $batchId)
            ->lockForUpdate()
            ->first();

        if ($batch === null) {
            return;
        }

        $avail = round((float) $batch->qty_on_hand - (float) $batch->qty_reserved, 4);
        if ($avail + 0.0001 < $qty) {
            throw new \DomainException(sprintf(
                'Cannot reverse GRN: batch %s only has %.4f remaining unreserved units (need %.4f).',
                (string) $batch->batch_number,
                $avail,
                $qty,
            ));
        }

        $now = now();
        $newOnHand = max(0.0, round((float) $batch->qty_on_hand - $qty, 4));
        $newStatus = $newOnHand <= 0.00001 ? 'DEPLETED' : (string) $batch->status;

        DB::table('inventory_batches')
            ->where('id', $batchId)
            ->update([
                'qty_on_hand' => $newOnHand,
                'status' => $newStatus,
                'updated_at' => $now,
            ]);

        DB::table('inventory_batch_movements')->insert([
            'id' => (string) Str::uuid7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'batch_id' => $batchId,
            'product_id' => $productId,
            'movement_type' => 'OUT',
            'allocation_strategy' => 'MANUAL',
            'from_bin_id' => $batch->bin_id,
            'to_bin_id' => null,
            'qty_delta' => -round($qty, 4),
            'balance_after' => $newOnHand,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'notes' => $notes,
            'created_by' => $actorId,
            'is_sample_data' => false,
            'created_at' => $now,
        ]);
    }

    /**
     * Allocates outbound batch stock inside an existing DB transaction for DO, Transfer, Stock Adjustment, or POS.
     *
     * @return list<array{batch_id: string, batch_number: string, bin_id: ?string, expiry_date: ?string, qty: float, unit_cost: float}>
     */
    public function allocateForTransaction(
        string $tenantId,
        string $branchId,
        string $productId,
        float $qty,
        string $referenceType,
        string $referenceId,
        ?string $actorId = null,
        string $strategy = 'FEFO',
        ?string $preferredBatchId = null,
        ?string $preferredBinId = null,
        bool $excludeExpired = true,
        bool $allowShortfall = false,
        ?string $notes = null,
    ): array {
        $requestedQty = round($qty, 4);
        if ($requestedQty <= 0.0) {
            return [];
        }

        $strategyNorm = strtoupper($strategy) === 'FIFO' ? 'FIFO' : 'FEFO';

        $query = DB::table('inventory_batches as b')
            ->where('b.tenant_id', $tenantId)
            ->where('b.branch_id', $branchId)
            ->where('b.product_id', $productId)
            ->where('b.status', 'ACTIVE')
            ->whereRaw('(b.qty_on_hand - b.qty_reserved) > 0');

        if ($preferredBatchId !== null && $preferredBatchId !== '') {
            $query->where('b.id', $preferredBatchId);
        }
        if ($preferredBinId !== null && $preferredBinId !== '') {
            $query->where('b.bin_id', $preferredBinId);
        }

        if ($excludeExpired) {
            $query->where(static function ($q): void {
                $q->whereNull('b.expiry_date')
                    ->orWhere('b.expiry_date', '>=', now()->toDateString());
            });
        }

        if ($strategyNorm === 'FIFO') {
            $query->orderBy('b.received_at', 'asc')
                ->orderByRaw('b.expiry_date ASC NULLS LAST')
                ->orderBy('b.id', 'asc');
        } else {
            $query->orderByRaw('b.expiry_date ASC NULLS LAST')
                ->orderBy('b.received_at', 'asc')
                ->orderBy('b.id', 'asc');
        }

        $candidates = $query->lockForUpdate()->get([
            'b.id',
            'b.batch_number',
            'b.bin_id',
            'b.expiry_date',
            'b.qty_on_hand',
            'b.qty_reserved',
            'b.unit_cost',
        ]);

        $remaining = $requestedQty;
        $allocations = [];
        $now = now();

        foreach ($candidates as $batch) {
            if ($remaining <= 0.00001) {
                break;
            }
            $available = round((float) $batch->qty_on_hand - (float) $batch->qty_reserved, 4);
            if ($available <= 0.0) {
                continue;
            }
            $take = round(min($available, $remaining), 4);
            $newOnHand = max(0.0, round((float) $batch->qty_on_hand - $take, 4));
            $newStatus = $newOnHand <= 0.00001 ? 'DEPLETED' : 'ACTIVE';

            DB::table('inventory_batches')
                ->where('tenant_id', $tenantId)
                ->where('id', $batch->id)
                ->update([
                    'qty_on_hand' => $newOnHand,
                    'status' => $newStatus,
                    'updated_at' => $now,
                ]);

            DB::table('inventory_batch_movements')->insert([
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'batch_id' => $batch->id,
                'product_id' => $productId,
                'movement_type' => 'OUT',
                'allocation_strategy' => $preferredBatchId ? 'MANUAL' : $strategyNorm,
                'from_bin_id' => $batch->bin_id,
                'to_bin_id' => null,
                'qty_delta' => -$take,
                'balance_after' => $newOnHand,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
                'created_by' => $actorId,
                'is_sample_data' => false,
                'created_at' => $now,
            ]);

            $allocations[] = [
                'batch_id' => (string) $batch->id,
                'batch_number' => (string) $batch->batch_number,
                'bin_id' => $batch->bin_id ? (string) $batch->bin_id : null,
                'expiry_date' => $batch->expiry_date ? (string) $batch->expiry_date : null,
                'qty' => $take,
                'unit_cost' => round((float) $batch->unit_cost, 4),
            ];

            $remaining = round($remaining - $take, 4);
        }

        if ($remaining > 0.0001 && ! $allowShortfall) {
            throw new \DomainException(sprintf(
                'Insufficient eligible non-expired batch stock for %s allocation (shortfall: %.4f).',
                $strategyNorm,
                $remaining,
            ));
        }

        return $allocations;
    }
}
