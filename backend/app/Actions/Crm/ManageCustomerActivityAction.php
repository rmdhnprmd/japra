<?php

declare(strict_types=1);

namespace App\Actions\Crm;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Manages CRM customer retention activities and follow-up summary metrics.
 */
final class ManageCustomerActivityAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(Tenant $tenant, ?string $customerId = null): array
    {
        return DB::table('crm_customer_activities as a')
            ->join('customers as c', 'c.id', '=', 'a.customer_id')
            ->where('a.tenant_id', $tenant->id)
            ->when($customerId !== null && $customerId !== '', static fn ($q) => $q->where('a.customer_id', $customerId))
            ->select([
                'a.id',
                'a.customer_id',
                'c.code as customer_code',
                'c.name as customer_name',
                'a.branch_id',
                'a.activity_type',
                'a.subject',
                'a.notes',
                'a.outcome',
                'a.next_follow_up_at',
                'a.created_at',
            ])
            ->orderByDesc('a.created_at')
            ->limit(100)
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'customer_id' => (string) $row->customer_id,
                'customer_code' => (string) $row->customer_code,
                'customer_name' => (string) $row->customer_name,
                'branch_id' => $row->branch_id !== null ? (string) $row->branch_id : null,
                'activity_type' => (string) $row->activity_type,
                'subject' => (string) $row->subject,
                'notes' => $row->notes !== null ? (string) $row->notes : null,
                'outcome' => $row->outcome !== null ? (string) $row->outcome : null,
                'next_follow_up_at' => $row->next_follow_up_at !== null ? (string) $row->next_follow_up_at : null,
                'created_at' => (string) $row->created_at,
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

        DB::table('crm_customer_activities')->insert([
            'id' => $id,
            'tenant_id' => $tenant->id,
            'customer_id' => (string) $data['customer_id'],
            'branch_id' => $data['branch_id'] ?? null,
            'activity_type' => strtoupper((string) $data['activity_type']),
            'subject' => trim((string) $data['subject']),
            'notes' => $data['notes'] ?? null,
            'outcome' => $data['outcome'] ?? null,
            'next_follow_up_at' => $data['next_follow_up_at'] ?? null,
            'created_by' => $actor->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: isset($data['branch_id']) && is_string($data['branch_id']) ? $data['branch_id'] : $actor->branch_id,
            actorId: $actor->id,
            eventType: 'CRM_ACTIVITY_LOGGED',
            targetType: 'CRM_CUSTOMER_ACTIVITY',
            targetId: $id,
            auditMetadata: ['customer_id' => $data['customer_id'], 'activity_type' => $data['activity_type']],
        );

        return collect($this->list($tenant, (string) $data['customer_id']))->firstWhere('id', $id) ?? ['id' => $id];
    }

    /**
     * @return array<string, mixed>
     */
    public function overview(Tenant $tenant): array
    {
        $enrolledMembers = DB::table('crm_loyalty_accounts')->where('tenant_id', $tenant->id)->count();
        $totalPointsOutstanding = (int) DB::table('crm_loyalty_accounts')->where('tenant_id', $tenant->id)->sum('points_balance');
        $activeVouchers = DB::table('crm_vouchers')->where('tenant_id', $tenant->id)->where('is_active', true)->count();
        $totalRedemptions = DB::table('crm_voucher_redemptions')->where('tenant_id', $tenant->id)->count();
        $upcomingFollowUps = DB::table('crm_customer_activities')
            ->where('tenant_id', $tenant->id)
            ->whereNotNull('next_follow_up_at')
            ->where('next_follow_up_at', '>=', now())
            ->count();

        return [
            'enrolled_members' => $enrolledMembers,
            'total_points_outstanding' => $totalPointsOutstanding,
            'active_vouchers' => $activeVouchers,
            'total_voucher_redemptions' => $totalRedemptions,
            'upcoming_follow_ups' => $upcomingFollowUps,
        ];
    }
}
