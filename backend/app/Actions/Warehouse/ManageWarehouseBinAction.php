<?php

declare(strict_types=1);

namespace App\Actions\Warehouse;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class ManageWarehouseBinAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(Tenant $tenant, ?string $branchId = null, bool $activeOnly = false): array
    {
        $query = DB::table('warehouse_bins as wb')
            ->join('branches as br', 'br.id', '=', 'wb.branch_id')
            ->leftJoin('inventory_batches as ib', static function ($join): void {
                $join->on('ib.bin_id', '=', 'wb.id')
                    ->where('ib.status', '=', 'ACTIVE');
            })
            ->where('wb.tenant_id', $tenant->id)
            ->groupBy([
                'wb.id',
                'wb.branch_id',
                'br.name',
                'wb.bin_code',
                'wb.name',
                'wb.zone',
                'wb.aisle',
                'wb.rack',
                'wb.level',
                'wb.capacity_qty',
                'wb.is_active',
                'wb.created_at',
            ])
            ->orderBy('br.name')
            ->orderBy('wb.bin_code');

        if ($branchId !== null && $branchId !== '') {
            $query->where('wb.branch_id', $branchId);
        }

        if ($activeOnly) {
            $query->where('wb.is_active', true);
        }

        return $query->select([
            'wb.id',
            'wb.branch_id',
            'br.name as branch_name',
            'wb.bin_code',
            'wb.name',
            'wb.zone',
            'wb.aisle',
            'wb.rack',
            'wb.level',
            'wb.capacity_qty',
            'wb.is_active',
            'wb.created_at',
            DB::raw('COUNT(ib.id)::int AS active_batch_count'),
            DB::raw('COALESCE(SUM(ib.qty_on_hand), 0) AS total_qty_on_hand'),
        ])->get()->map(static fn (object $r): array => (array) $r)->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function create(Tenant $tenant, User $actor, array $data): array
    {
        $id = (string) Str::uuid7();
        $now = now();
        $binCode = strtoupper(trim((string) $data['bin_code']));

        DB::table('warehouse_bins')->insert([
            'id' => $id,
            'tenant_id' => $tenant->id,
            'branch_id' => (string) $data['branch_id'],
            'bin_code' => $binCode,
            'name' => trim((string) $data['name']),
            'zone' => isset($data['zone']) && $data['zone'] !== '' ? strtoupper(trim((string) $data['zone'])) : null,
            'aisle' => isset($data['aisle']) && $data['aisle'] !== '' ? trim((string) $data['aisle']) : null,
            'rack' => isset($data['rack']) && $data['rack'] !== '' ? trim((string) $data['rack']) : null,
            'level' => isset($data['level']) && $data['level'] !== '' ? trim((string) $data['level']) : null,
            'capacity_qty' => array_key_exists('capacity_qty', $data) && $data['capacity_qty'] !== null ? (float) $data['capacity_qty'] : null,
            'is_active' => (bool) ($data['is_active'] ?? true),
            'is_sample_data' => false,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $data['branch_id'],
            actorId: $actor->id,
            eventType: 'WAREHOUSE_BIN_CREATED',
            targetType: 'WAREHOUSE_BIN',
            targetId: $id,
            auditMetadata: ['bin_code' => $binCode],
        );

        return (array) DB::table('warehouse_bins')->where('id', $id)->first();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array<string, mixed>
     */
    public function update(Tenant $tenant, User $actor, string $binId, array $data): ?array
    {
        $existing = DB::table('warehouse_bins')
            ->where('tenant_id', $tenant->id)
            ->where('id', $binId)
            ->first();

        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        foreach (['name', 'zone', 'aisle', 'rack', 'level', 'capacity_qty', 'is_active'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }

        DB::table('warehouse_bins')
            ->where('tenant_id', $tenant->id)
            ->where('id', $binId)
            ->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $existing->branch_id,
            actorId: $actor->id,
            eventType: 'WAREHOUSE_BIN_UPDATED',
            targetType: 'WAREHOUSE_BIN',
            targetId: $binId,
            auditMetadata: ['fields' => array_keys($updates)],
        );

        return (array) DB::table('warehouse_bins')->where('id', $binId)->first();
    }
}
