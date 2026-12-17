<?php

declare(strict_types=1);

namespace App\Actions\Crm;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Manages CRM Loyalty Tiers (list, create, update).
 */
final class ManageLoyaltyTierAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(Tenant $tenant): array
    {
        return DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenant->id)
            ->orderBy('sort_order')
            ->orderBy('min_lifetime_spend')
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'code' => (string) $row->code,
                'name' => (string) $row->name,
                'min_lifetime_spend' => (float) $row->min_lifetime_spend,
                'min_points' => (int) $row->min_points,
                'earn_rate_per_10k' => (float) $row->earn_rate_per_10k,
                'point_value_idr' => (float) $row->point_value_idr,
                'discount_pct' => (float) $row->discount_pct,
                'points_expiry_days' => $row->points_expiry_days !== null ? (int) $row->points_expiry_days : null,
                'sort_order' => (int) $row->sort_order,
                'is_active' => (bool) $row->is_active,
            ])
            ->values()
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function create(Tenant $tenant, User $actor, array $data): array
    {
        $id = Uuid::v7()->toRfc4122();
        $code = strtoupper(trim((string) $data['code']));

        DB::table('crm_loyalty_tiers')->insert([
            'id' => $id,
            'tenant_id' => $tenant->id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'min_lifetime_spend' => round((float) ($data['min_lifetime_spend'] ?? 0), 4),
            'min_points' => (int) ($data['min_points'] ?? 0),
            'earn_rate_per_10k' => round((float) ($data['earn_rate_per_10k'] ?? 1), 4),
            'point_value_idr' => round((float) ($data['point_value_idr'] ?? 100), 4),
            'discount_pct' => round((float) ($data['discount_pct'] ?? 0), 4),
            'points_expiry_days' => isset($data['points_expiry_days']) && $data['points_expiry_days'] !== null ? (int) $data['points_expiry_days'] : null,
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'is_active' => (bool) ($data['is_active'] ?? true),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'CRM_LOYALTY_TIER_CREATED',
            targetType: 'CRM_LOYALTY_TIER',
            targetId: $id,
            auditMetadata: ['code' => $code, 'name' => $data['name']],
        );

        return $this->findById($tenant, $id);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array<string, mixed>
     */
    public function update(Tenant $tenant, User $actor, string $tierId, array $data): ?array
    {
        $existing = DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenant->id)
            ->where('id', $tierId)
            ->first();

        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        foreach (['name', 'min_lifetime_spend', 'min_points', 'earn_rate_per_10k', 'point_value_idr', 'discount_pct', 'points_expiry_days', 'sort_order', 'is_active'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }

        DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenant->id)
            ->where('id', $tierId)
            ->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'CRM_LOYALTY_TIER_UPDATED',
            targetType: 'CRM_LOYALTY_TIER',
            targetId: $tierId,
            auditMetadata: $updates,
        );

        return $this->findById($tenant, $tierId);
    }

    /**
     * @return array<string, mixed>
     */
    private function findById(Tenant $tenant, string $tierId): array
    {
        $row = DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenant->id)
            ->where('id', $tierId)
            ->firstOrFail();

        return [
            'id' => (string) $row->id,
            'code' => (string) $row->code,
            'name' => (string) $row->name,
            'min_lifetime_spend' => (float) $row->min_lifetime_spend,
            'min_points' => (int) $row->min_points,
            'earn_rate_per_10k' => (float) $row->earn_rate_per_10k,
            'point_value_idr' => (float) $row->point_value_idr,
            'discount_pct' => (float) $row->discount_pct,
            'points_expiry_days' => $row->points_expiry_days !== null ? (int) $row->points_expiry_days : null,
            'sort_order' => (int) $row->sort_order,
            'is_active' => (bool) $row->is_active,
        ];
    }
}
