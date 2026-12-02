<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Platform Tenant Directory & Demo Leads management via pgsql_super_admin (PRD 15 §4.1).
 */
final class ManagePlatformTenantsAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listTenants(?string $status = null, ?string $search = null): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $query = $conn->table('tenants as t')
            ->select([
                't.id',
                't.legal_name',
                't.display_name',
                't.slug',
                't.entity_type',
                't.sod_profile',
                't.subscription_tier',
                't.status',
                't.trial_ends_at',
                't.suspended_at',
                't.hard_suspended_at',
                't.purge_scheduled_at',
                't.contract_quota_overrides',
                't.created_at',
                DB::raw('(SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.id) AS branch_count'),
                DB::raw('(SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) AS user_count'),
            ])
            ->orderByDesc('t.created_at');

        if ($status !== null && $status !== '') {
            $query->where('t.status', strtoupper($status));
        }

        if ($search !== null && trim($search) !== '') {
            $term = '%'.strtolower(trim($search)).'%';
            $query->where(static function ($q) use ($term): void {
                $q->whereRaw('LOWER(t.legal_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(t.display_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(t.slug) LIKE ?', [$term]);
            });
        }

        $tenants = $query->limit(100)->get();
        $tenantIds = $tenants->pluck('id')->all();

        $entitlementsByTenant = [];
        if ($tenantIds !== []) {
            $rows = $conn->table('tenant_module_entitlements')
                ->whereIn('tenant_id', $tenantIds)
                ->where('is_enabled', true)
                ->get(['tenant_id', 'module_code', 'source', 'expires_at']);

            foreach ($rows as $row) {
                $entitlementsByTenant[(string) $row->tenant_id][] = [
                    'module_code' => (string) $row->module_code,
                    'source' => (string) $row->source,
                    'expires_at' => $row->expires_at !== null ? (string) $row->expires_at : null,
                ];
            }
        }

        return $tenants->map(static function (object $row) use ($entitlementsByTenant): array {
            $overrides = is_string($row->contract_quota_overrides)
                ? json_decode($row->contract_quota_overrides, true)
                : $row->contract_quota_overrides;

            return [
                'id' => (string) $row->id,
                'legal_name' => (string) $row->legal_name,
                'display_name' => (string) $row->display_name,
                'slug' => (string) $row->slug,
                'entity_type' => (string) $row->entity_type,
                'sod_profile' => (string) $row->sod_profile,
                'subscription_tier' => (string) $row->subscription_tier,
                'status' => (string) $row->status,
                'branch_count' => (int) $row->branch_count,
                'user_count' => (int) $row->user_count,
                'trial_ends_at' => $row->trial_ends_at !== null ? (string) $row->trial_ends_at : null,
                'suspended_at' => $row->suspended_at !== null ? (string) $row->suspended_at : null,
                'hard_suspended_at' => $row->hard_suspended_at !== null ? (string) $row->hard_suspended_at : null,
                'purge_scheduled_at' => $row->purge_scheduled_at !== null ? (string) $row->purge_scheduled_at : null,
                'contract_quota_overrides' => is_array($overrides) ? $overrides : [],
                'enabled_modules' => $entitlementsByTenant[(string) $row->id] ?? [],
                'created_at' => (string) $row->created_at,
            ];
        })->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updateTenant(PlatformUser $actor, string $tenantId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('tenants')->where('id', $tenantId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('status', $data)) {
            $newStatus = strtoupper((string) $data['status']);
            $updates['status'] = $newStatus;
            if ($newStatus === 'SUSPENDED_READ_ONLY' && $existing->suspended_at === null) {
                $updates['suspended_at'] = now();
            }
            if ($newStatus === 'HARD_SUSPENDED' && $existing->hard_suspended_at === null) {
                $updates['hard_suspended_at'] = now();
            }
            if ($newStatus === 'ACTIVE') {
                $updates['suspended_at'] = null;
                $updates['hard_suspended_at'] = null;
            }
        }

        if (array_key_exists('subscription_tier', $data)) {
            $updates['subscription_tier'] = strtoupper((string) $data['subscription_tier']);
        }

        if (array_key_exists('contract_quota_overrides', $data)) {
            $updates['contract_quota_overrides'] = json_encode($data['contract_quota_overrides'] ?? [], JSON_THROW_ON_ERROR);
        }

        if (array_key_exists('purge_scheduled_at', $data)) {
            $updates['purge_scheduled_at'] = $data['purge_scheduled_at'];
        }

        $conn->table('tenants')->where('id', $tenantId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_TENANT_UPDATED',
            targetTenantId: $tenantId,
            targetType: 'tenant',
            targetId: $tenantId,
            auditMetadata: [
                'previous_status' => $existing->status,
                'previous_tier' => $existing->subscription_tier,
                'changes' => array_keys($data),
            ],
            ipAddress: $ipAddress,
        );

        $refreshed = $conn->table('tenants')->where('id', $tenantId)->first();

        return $refreshed !== null ? [
            'id' => (string) $refreshed->id,
            'legal_name' => (string) $refreshed->legal_name,
            'display_name' => (string) $refreshed->display_name,
            'slug' => (string) $refreshed->slug,
            'subscription_tier' => (string) $refreshed->subscription_tier,
            'status' => (string) $refreshed->status,
            'contract_quota_overrides' => is_string($refreshed->contract_quota_overrides)
                ? (json_decode($refreshed->contract_quota_overrides, true) ?: [])
                : [],
            'suspended_at' => $refreshed->suspended_at !== null ? (string) $refreshed->suspended_at : null,
            'hard_suspended_at' => $refreshed->hard_suspended_at !== null ? (string) $refreshed->hard_suspended_at : null,
            'purge_scheduled_at' => $refreshed->purge_scheduled_at !== null ? (string) $refreshed->purge_scheduled_at : null,
        ] : null;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listDemoLeads(?string $status = null): array
    {
        $query = DB::connection('pgsql_super_admin')
            ->table('demo_requests')
            ->orderByDesc('created_at');

        if ($status !== null && $status !== '') {
            $query->where('status', strtoupper($status));
        }

        return $query->limit(100)->get()->map(static fn (object $row): array => [
            'id' => (string) $row->id,
            'full_name' => (string) $row->full_name,
            'work_email' => (string) $row->work_email,
            'company_name' => (string) $row->company_name,
            'phone_number' => $row->phone_number !== null ? (string) $row->phone_number : null,
            'plan_interest' => $row->plan_interest !== null ? (string) $row->plan_interest : null,
            'branch_count_range' => $row->branch_count_range !== null ? (string) $row->branch_count_range : null,
            'notes' => $row->notes !== null ? (string) $row->notes : null,
            'status' => (string) $row->status,
            'assigned_to' => $row->assigned_to !== null ? (string) $row->assigned_to : null,
            'follow_up_notes' => $row->follow_up_notes !== null ? (string) $row->follow_up_notes : null,
            'created_at' => (string) $row->created_at,
        ])->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updateDemoLead(PlatformUser $actor, string $leadId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('demo_requests')->where('id', $leadId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('status', $data)) {
            $updates['status'] = strtoupper((string) $data['status']);
        }
        if (array_key_exists('follow_up_notes', $data)) {
            $updates['follow_up_notes'] = $data['follow_up_notes'];
        }
        if (array_key_exists('assigned_to', $data)) {
            $updates['assigned_to'] = $data['assigned_to'];
        }

        $conn->table('demo_requests')->where('id', $leadId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_DEMO_LEAD_UPDATED',
            targetType: 'demo_request',
            targetId: $leadId,
            auditMetadata: ['status' => $updates['status'] ?? $existing->status],
            ipAddress: $ipAddress,
        );

        $row = $conn->table('demo_requests')->where('id', $leadId)->first();

        return $row !== null ? [
            'id' => (string) $row->id,
            'full_name' => (string) $row->full_name,
            'work_email' => (string) $row->work_email,
            'company_name' => (string) $row->company_name,
            'status' => (string) $row->status,
            'assigned_to' => $row->assigned_to !== null ? (string) $row->assigned_to : null,
            'follow_up_notes' => $row->follow_up_notes !== null ? (string) $row->follow_up_notes : null,
        ] : null;
    }
}
