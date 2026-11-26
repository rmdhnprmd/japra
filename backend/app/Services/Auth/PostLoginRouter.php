<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Models\Tenant;
use App\Models\User;

/**
 * Deterministic post-login routing matrix aligned with PRD 12 §2.3.
 */
final class PostLoginRouter
{
    public function __construct(
        private readonly HandoffTicketService $handoffTickets,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function resolve(User $user, Tenant $tenant): array
    {
        $identifier = $user->email ?? $user->staff_id ?? $user->username ?? $user->id;
        $branchLabel = $user->branch?->name ?? 'All Branches (HQ)';
        $primaryRole = $user->roles->first()?->name ?? ($user->isTenantAdmin() ? 'Tenant Admin' : 'Branch Staff');
        $cookieName = (string) config('japra.cookies.erp', 'japra_erp_session');

        // 1. Hard Suspended Tenant Admin -> restricted to Billing & Account Recovery
        if ($tenant->status === 'HARD_SUSPENDED' && $user->isTenantAdmin()) {
            return [
                'destination_path' => '/workspace/billing',
                'destination_label' => 'app.japra.com/workspace/billing',
                'role_label' => 'Tenant Admin (Hard Suspended)',
                'identifier' => $identifier,
                'tenant_name' => $tenant->display_name,
                'tenant_slug' => $tenant->slug,
                'branch_label' => 'Billing & Account Recovery Only',
                'session_cookie_name' => $cookieName,
                'read_only_mode' => true,
                'notes' => 'PRD 12 §2.3: Hard Suspended Tenant Admin is restricted to Billing, Branch Archive, Data Export, 2FA, and Support Session.',
            ];
        }

        // 2. Tenant Admin with incomplete onboarding -> resume last saved step
        if ($user->isTenantAdmin() && $tenant->onboarding_completed_at === null) {
            $step = max(1, min(7, (int) $tenant->onboarding_step));
            $totalSteps = $tenant->totalOnboardingSteps();

            return [
                'destination_path' => "/onboarding/step-{$step}",
                'destination_label' => "app.japra.com/onboarding/step-{$step}",
                'role_label' => 'Tenant Admin (Onboarding)',
                'identifier' => $identifier,
                'tenant_name' => $tenant->display_name,
                'tenant_slug' => $tenant->slug,
                'branch_label' => "Wizard Step {$step} of {$totalSteps}",
                'session_cookie_name' => $cookieName,
                'read_only_mode' => false,
                'notes' => 'PRD 12 §2.3: Incomplete onboarding redirects directly to the last saved wizard step.',
            ];
        }

        // 3. Pure POS Cashier -> one-time 60s handoff ticket to pos.japra.com
        if ($user->isPureCashier()) {
            $handoffCode = $this->handoffTickets->issue('pos_handoff', [
                'user_id' => $user->id,
                'tenant_id' => $tenant->id,
                'branch_id' => $user->branch_id,
            ]);

            return [
                'destination_path' => "/pos/register?handoff_code={$handoffCode}",
                'destination_label' => "pos.japra.com/pos/register?handoff_code={$handoffCode}",
                'role_label' => 'POS Cashier',
                'identifier' => $identifier,
                'tenant_name' => $tenant->display_name,
                'tenant_slug' => $tenant->slug,
                'tenant_status' => $tenant->status,
                'is_tenant_admin' => false,
                'branch_label' => $branchLabel,
                'session_cookie_name' => $cookieName,
                'handoff_code' => $handoffCode,
                'read_only_mode' => $tenant->status === 'SUSPENDED_READ_ONLY',
                'notes' => 'PRD 12 §2.3: Pure Cashiers have no ERP dashboard and hand off via a 60s single-use ticket to the offline-ready POS PWA.',
            ];
        }

        // 4. Suspended Read-Only -> dashboard with mutations/approvals disabled
        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return [
                'destination_path' => '/dashboard',
                'destination_label' => 'app.japra.com/dashboard',
                'role_label' => "{$primaryRole} (Read-Only)",
                'identifier' => $identifier,
                'tenant_name' => $tenant->display_name,
                'tenant_slug' => $tenant->slug,
                'branch_label' => $branchLabel,
                'session_cookie_name' => $cookieName,
                'read_only_mode' => true,
                'notes' => 'PRD 12 §2.3: Workspace is in Suspended (Read-Only) mode. Historical data and reports remain viewable while mutations are disabled.',
            ];
        }

        // 5. Active / Trial / Grace Period -> ERP Executive or Branch Dashboard
        return [
            'destination_path' => '/dashboard',
            'destination_label' => 'app.japra.com/dashboard',
            'role_label' => $primaryRole,
            'identifier' => $identifier,
            'tenant_name' => $tenant->display_name,
            'tenant_slug' => $tenant->slug,
            'tenant_status' => $tenant->status,
            'is_tenant_admin' => $user->isTenantAdmin(),
            'branch_label' => $branchLabel,
            'session_cookie_name' => $cookieName,
            'read_only_mode' => false,
            'notes' => $user->isTenantAdmin()
                ? 'PRD 12 §2.3: Active Tenant Admin routes to Executive Overview.'
                : 'PRD 12 §2.3: Back-office branch staff route directly to their assigned branch dashboard.',
        ];
    }
}

