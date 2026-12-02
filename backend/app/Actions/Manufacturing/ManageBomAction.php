<?php

declare(strict_types=1);

namespace App\Actions\Manufacturing;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Bills of Materials (BOM) definitions and component recipes.
 */
final class ManageBomAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(Tenant $tenant, ?string $branchId = null, ?string $status = null): array
    {
        $query = DB::table('manufacturing_boms as b')
            ->join('products as fp', 'fp.id', '=', 'b.finished_product_id')
            ->leftJoin('branches as br', 'br.id', '=', 'b.branch_id')
            ->where('b.tenant_id', $tenant->id)
            ->orderByDesc('b.created_at');

        if ($branchId !== null && $branchId !== '') {
            $query->where('b.branch_id', $branchId);
        }
        if ($status !== null && $status !== '') {
            $query->where('b.status', strtoupper($status));
        }

        $boms = $query->get([
            'b.id',
            'b.branch_id',
            'br.name as branch_name',
            'b.bom_code',
            'b.name',
            'b.finished_product_id',
            'fp.sku as finished_product_sku',
            'fp.name as finished_product_name',
            'b.output_qty',
            'b.version',
            'b.status',
            'b.standard_overhead_cost',
            'b.standard_labor_cost',
            'b.notes',
            'b.created_at',
            'b.updated_at',
        ]);

        if ($boms->isEmpty()) {
            return [];
        }

        $bomIds = $boms->pluck('id')->all();
        $items = DB::table('manufacturing_bom_items as i')
            ->join('products as cp', 'cp.id', '=', 'i.component_product_id')
            ->where('i.tenant_id', $tenant->id)
            ->whereIn('i.bom_id', $bomIds)
            ->orderBy('cp.name')
            ->get([
                'i.id',
                'i.bom_id',
                'i.component_product_id',
                'cp.sku as component_sku',
                'cp.name as component_name',
                'i.qty_required',
                'i.scrap_pct',
                'i.notes',
            ])
            ->groupBy('bom_id');

        return $boms->map(static function ($bom) use ($items): array {
            $bomItems = ($items->get($bom->id) ?? collect())->map(static fn ($it): array => [
                'id' => (string) $it->id,
                'component_product_id' => (string) $it->component_product_id,
                'component_sku' => (string) $it->component_sku,
                'component_name' => (string) $it->component_name,
                'qty_required' => (float) $it->qty_required,
                'scrap_pct' => (float) $it->scrap_pct,
                'notes' => $it->notes,
            ])->values()->all();

            return [
                'id' => (string) $bom->id,
                'branch_id' => (string) $bom->branch_id,
                'branch_name' => $bom->branch_name,
                'bom_code' => (string) $bom->bom_code,
                'name' => (string) $bom->name,
                'finished_product_id' => (string) $bom->finished_product_id,
                'finished_product_sku' => (string) $bom->finished_product_sku,
                'finished_product_name' => (string) $bom->finished_product_name,
                'output_qty' => (float) $bom->output_qty,
                'version' => (int) $bom->version,
                'status' => (string) $bom->status,
                'standard_overhead_cost' => (float) $bom->standard_overhead_cost,
                'standard_labor_cost' => (float) $bom->standard_labor_cost,
                'notes' => $bom->notes,
                'items' => $bomItems,
                'created_at' => (string) $bom->created_at,
                'updated_at' => (string) $bom->updated_at,
            ];
        })->values()->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function create(Tenant $tenant, User $actor, array $data): array
    {
        $bomId = Uuid::v7()->toRfc4122();
        $bomCode = strtoupper(trim((string) $data['bom_code']));
        $latestVersion = (int) DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('bom_code', $bomCode)
            ->max('version');
        $version = $latestVersion + 1;
        $status = strtoupper((string) ($data['status'] ?? 'ACTIVE'));

        DB::transaction(static function () use ($tenant, $actor, $bomId, $bomCode, $version, $status, $data): void {
            DB::table('manufacturing_boms')->insert([
                'id' => $bomId,
                'tenant_id' => $tenant->id,
                'branch_id' => $data['branch_id'],
                'bom_code' => $bomCode,
                'name' => trim((string) $data['name']),
                'finished_product_id' => $data['finished_product_id'],
                'output_qty' => number_format((float) ($data['output_qty'] ?? 1), 4, '.', ''),
                'version' => $version,
                'status' => $status,
                'standard_overhead_cost' => number_format((float) ($data['standard_overhead_cost'] ?? 0), 4, '.', ''),
                'standard_labor_cost' => number_format((float) ($data['standard_labor_cost'] ?? 0), 4, '.', ''),
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'approved_by' => $status === 'ACTIVE' ? $actor->id : null,
                'approved_at' => $status === 'ACTIVE' ? now() : null,
                'is_sample_data' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            foreach ($data['items'] as $item) {
                DB::table('manufacturing_bom_items')->insert([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'bom_id' => $bomId,
                    'component_product_id' => $item['component_product_id'],
                    'qty_required' => number_format((float) $item['qty_required'], 4, '.', ''),
                    'scrap_pct' => number_format((float) ($item['scrap_pct'] ?? 0), 4, '.', ''),
                    'notes' => $item['notes'] ?? null,
                    'is_sample_data' => false,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        });

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $data['branch_id'],
            actorId: $actor->id,
            eventType: 'MFG_BOM_CREATED',
            targetType: 'MANUFACTURING_BOM',
            targetId: $bomId,
            auditMetadata: ['bom_code' => $bomCode, 'version' => $version, 'item_count' => count($data['items'])],
        );

        $all = $this->list($tenant);
        foreach ($all as $row) {
            if ($row['id'] === $bomId) {
                return $row;
            }
        }

        return ['id' => $bomId, 'bom_code' => $bomCode, 'version' => $version];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array<string, mixed>
     */
    public function updateStatus(Tenant $tenant, User $actor, string $bomId, array $data): ?array
    {
        $existing = DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('id', $bomId)
            ->first();

        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (isset($data['status'])) {
            $updates['status'] = strtoupper((string) $data['status']);
            if ($updates['status'] === 'ACTIVE' && $existing->approved_at === null) {
                $updates['approved_by'] = $actor->id;
                $updates['approved_at'] = now();
            }
        }
        if (array_key_exists('standard_overhead_cost', $data)) {
            $updates['standard_overhead_cost'] = number_format((float) $data['standard_overhead_cost'], 4, '.', '');
        }
        if (array_key_exists('standard_labor_cost', $data)) {
            $updates['standard_labor_cost'] = number_format((float) $data['standard_labor_cost'], 4, '.', '');
        }
        if (array_key_exists('notes', $data)) {
            $updates['notes'] = $data['notes'];
        }

        DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('id', $bomId)
            ->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $existing->branch_id,
            actorId: $actor->id,
            eventType: 'MFG_BOM_UPDATED',
            targetType: 'MANUFACTURING_BOM',
            targetId: $bomId,
            auditMetadata: ['status' => $updates['status'] ?? $existing->status],
        );

        foreach ($this->list($tenant) as $row) {
            if ($row['id'] === $bomId) {
                return $row;
            }
        }

        return null;
    }
}
