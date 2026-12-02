<?php

declare(strict_types=1);

namespace App\Actions\Warehouse;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

final class ManageInventoryBatchAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $filters
     * @return list<array<string, mixed>>
     */
    public function listBatches(Tenant $tenant, array $filters = []): array
    {
        $query = DB::table('inventory_batches as b')
            ->join('products as p', 'p.id', '=', 'b.product_id')
            ->join('branches as br', 'br.id', '=', 'b.branch_id')
            ->leftJoin('warehouse_bins as bin', 'bin.id', '=', 'b.bin_id')
            ->where('b.tenant_id', $tenant->id)
            ->orderByRaw('b.expiry_date ASC NULLS LAST')
            ->orderBy('b.received_at', 'desc');

        if (! empty($filters['branch_id'])) {
            $query->where('b.branch_id', (string) $filters['branch_id']);
        }
        if (! empty($filters['product_id'])) {
            $query->where('b.product_id', (string) $filters['product_id']);
        }
        if (! empty($filters['bin_id'])) {
            $query->where('b.bin_id', (string) $filters['bin_id']);
        }
        if (! empty($filters['status'])) {
            $query->where('b.status', strtoupper((string) $filters['status']));
        }
        if (! empty($filters['search'])) {
            $term = '%'.strtolower(trim((string) $filters['search'])).'%';
            $query->where(static function ($q) use ($term): void {
                $q->whereRaw('LOWER(b.batch_number) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(p.name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(p.sku) LIKE ?', [$term]);
            });
        }

        return $query->limit(200)->select([
            'b.id',
            'b.branch_id',
            'br.name as branch_name',
            'b.product_id',
            'p.sku as product_sku',
            'p.name as product_name',
            'b.bin_id',
            'bin.bin_code',
            'bin.name as bin_name',
            'b.batch_number',
            'b.manufactured_date',
            'b.expiry_date',
            'b.received_at',
            'b.qty_initial',
            'b.qty_on_hand',
            'b.qty_reserved',
            'b.unit_cost',
            'b.status',
            'b.source_type',
            'b.notes',
        ])->get()->map(static fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function receiveBatch(Tenant $tenant, User $actor, array $data): array
    {
        $branchId = (string) $data['branch_id'];
        $productId = (string) $data['product_id'];
        $binId = isset($data['bin_id']) && $data['bin_id'] !== '' ? (string) $data['bin_id'] : null;
        $batchNumber = strtoupper(trim((string) $data['batch_number']));
        $qty = round((float) $data['qty'], 4);
        $unitCost = round((float) ($data['unit_cost'] ?? 0), 4);
        $sourceType = strtoupper((string) ($data['source_type'] ?? 'MANUAL'));
        $sourceId = isset($data['source_id']) && $data['source_id'] !== '' ? (string) $data['source_id'] : null;
        $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;

        if ($binId !== null) {
            $binValid = DB::table('warehouse_bins')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branchId)
                ->where('id', $binId)
                ->where('is_active', true)
                ->exists();

            if (! $binValid) {
                return [
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => ['error' => 'INVALID_WAREHOUSE_BIN', 'message' => 'Target bin does not exist or is inactive in this branch.'],
                ];
            }
        }

        return DB::transaction(function () use (
            $tenant,
            $actor,
            $branchId,
            $productId,
            $binId,
            $batchNumber,
            $qty,
            $unitCost,
            $sourceType,
            $sourceId,
            $notes,
            $data,
        ): array {
            $now = now();
            $existing = DB::table('inventory_batches')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branchId)
                ->where('product_id', $productId)
                ->where('batch_number', $batchNumber)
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
                        'status' => $existing->status === 'DEPLETED' ? 'ACTIVE' : $existing->status,
                        'updated_at' => $now,
                    ]);
                $balanceAfter = $newOnHand;
            } else {
                $batchId = (string) Str::uuid7();
                $balanceAfter = $qty;
                DB::table('inventory_batches')->insert([
                    'id' => $batchId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branchId,
                    'product_id' => $productId,
                    'bin_id' => $binId,
                    'batch_number' => $batchNumber,
                    'manufactured_date' => $data['manufactured_date'] ?? null,
                    'expiry_date' => $data['expiry_date'] ?? null,
                    'received_at' => $now,
                    'qty_initial' => $qty,
                    'qty_on_hand' => $qty,
                    'qty_reserved' => 0,
                    'unit_cost' => $unitCost,
                    'status' => 'ACTIVE',
                    'source_type' => $sourceType,
                    'source_id' => $sourceId,
                    'notes' => $notes,
                    'is_sample_data' => false,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            DB::table('products')
                ->where('tenant_id', $tenant->id)
                ->where('id', $productId)
                ->where('track_batch_expiry', false)
                ->update(['track_batch_expiry' => true, 'updated_at' => $now]);

            DB::table('inventory_batch_movements')->insert([
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'batch_id' => $batchId,
                'product_id' => $productId,
                'movement_type' => 'IN',
                'allocation_strategy' => 'MANUAL',
                'from_bin_id' => null,
                'to_bin_id' => $binId,
                'qty_delta' => $qty,
                'balance_after' => $balanceAfter,
                'reference_type' => $sourceType,
                'reference_id' => $sourceId,
                'notes' => $notes,
                'created_by' => $actor->id,
                'is_sample_data' => false,
                'created_at' => $now,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branchId,
                actorId: $actor->id,
                eventType: 'WAREHOUSE_BATCH_RECEIVED',
                targetType: 'INVENTORY_BATCH',
                targetId: $batchId,
                auditMetadata: ['batch_number' => $batchNumber, 'qty' => $qty, 'bin_id' => $binId],
            );

            return [
                'http_status' => Response::HTTP_CREATED,
                'body' => ['batch' => (array) DB::table('inventory_batches')->where('id', $batchId)->first()],
            ];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function transferBin(Tenant $tenant, User $actor, string $batchId, array $data): array
    {
        $toBinId = (string) $data['to_bin_id'];
        $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;

        return DB::transaction(function () use ($tenant, $actor, $batchId, $toBinId, $notes): array {
            $batch = DB::table('inventory_batches')
                ->where('tenant_id', $tenant->id)
                ->where('id', $batchId)
                ->lockForUpdate()
                ->first();

            if ($batch === null) {
                return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'BATCH_NOT_FOUND']];
            }

            $targetBin = DB::table('warehouse_bins')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $batch->branch_id)
                ->where('id', $toBinId)
                ->where('is_active', true)
                ->first();

            if ($targetBin === null) {
                return [
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => ['error' => 'INVALID_TARGET_BIN', 'message' => 'Target bin must be active in the same branch.'],
                ];
            }

            $now = now();
            DB::table('inventory_batches')
                ->where('id', $batchId)
                ->update(['bin_id' => $toBinId, 'updated_at' => $now]);

            DB::table('inventory_batch_movements')->insert([
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenant->id,
                'branch_id' => (string) $batch->branch_id,
                'batch_id' => $batchId,
                'product_id' => (string) $batch->product_id,
                'movement_type' => 'BIN_TRANSFER',
                'allocation_strategy' => 'MANUAL',
                'from_bin_id' => $batch->bin_id,
                'to_bin_id' => $toBinId,
                'qty_delta' => 0,
                'balance_after' => (float) $batch->qty_on_hand,
                'reference_type' => 'BIN_TRANSFER',
                'reference_id' => null,
                'notes' => $notes,
                'created_by' => $actor->id,
                'is_sample_data' => false,
                'created_at' => $now,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: (string) $batch->branch_id,
                actorId: $actor->id,
                eventType: 'WAREHOUSE_BATCH_BIN_TRANSFERRED',
                targetType: 'INVENTORY_BATCH',
                targetId: $batchId,
                auditMetadata: ['from_bin_id' => $batch->bin_id, 'to_bin_id' => $toBinId],
            );

            return [
                'http_status' => Response::HTTP_OK,
                'body' => ['batch' => (array) DB::table('inventory_batches')->where('id', $batchId)->first()],
            ];
        });
    }

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function updateStatus(Tenant $tenant, User $actor, string $batchId, string $status, ?string $notes = null): array
    {
        $batch = DB::table('inventory_batches')
            ->where('tenant_id', $tenant->id)
            ->where('id', $batchId)
            ->first();

        if ($batch === null) {
            return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'BATCH_NOT_FOUND']];
        }

        $now = now();
        $updates = ['status' => $status, 'updated_at' => $now];
        if ($notes !== null && $notes !== '') {
            $updates['notes'] = $notes;
        }

        DB::table('inventory_batches')
            ->where('tenant_id', $tenant->id)
            ->where('id', $batchId)
            ->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $batch->branch_id,
            actorId: $actor->id,
            eventType: 'WAREHOUSE_BATCH_STATUS_UPDATED',
            targetType: 'INVENTORY_BATCH',
            targetId: $batchId,
            auditMetadata: ['from' => $batch->status, 'to' => $status],
        );

        return [
            'http_status' => Response::HTTP_OK,
            'body' => ['batch' => (array) DB::table('inventory_batches')->where('id', $batchId)->first()],
        ];
    }
}
