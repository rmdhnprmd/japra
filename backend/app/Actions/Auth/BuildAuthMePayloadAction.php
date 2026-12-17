<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\BusinessUnit;
use App\Models\DeputyAssignment;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\TenantContext;
use App\Services\Workspace\WorkspaceQuotaService;

/**
 * Assembles the authenticated `/api/auth/me` session payload including permissions,
 * active deputy delegation, tenant quotas, visible organization hierarchy, and DDNS flags.
 */
final class BuildAuthMePayloadAction
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly DigitalSignaturePolicy $signaturePolicy,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function execute(User $user, TenantContext $context): array
    {
        $user->loadMissing(['roles.permissions', 'tenant', 'branch']);

        $tenant = $user->tenant;
        $isTenantAdmin = $user->isTenantAdmin();

        $activeDeputy = DeputyAssignment::where('tenant_id', $user->tenant_id)
            ->where('deputy_user_id', $user->id)
            ->currentlyActive()
            ->with('delegator:id,full_name')
            ->first();

        $permissions = $user->roles
            ->flatMap(static fn ($role) => $role->permissions)
            ->unique('code')
            ->values();

        $permissionCodes = $permissions->pluck('code')->values()->all();
        $taskMarkers = $permissions->pluck('task_marker')->unique()->values()->all();

        $units = BusinessUnit::where('tenant_id', $user->tenant_id)
            ->where('status', 'ACTIVE')
            ->with(['branches' => static fn ($q) => $q->where('status', 'ACTIVE')->orderBy('created_at')])
            ->orderBy('created_at')
            ->get();

        $allActiveBranches = $units->flatMap(static fn (BusinessUnit $unit) => $unit->branches);
        $unionActiveModules = $allActiveBranches
            ->flatMap(static fn ($branch): array => is_array($branch->active_modules) ? $branch->active_modules : [])
            ->unique()
            ->values()
            ->all();

        $hasUnitWithMultipleBranches = $units->contains(static fn (BusinessUnit $unit): bool => $unit->branches->count() >= 2);
        $activeInventoryUnitsCount = $units
            ->filter(static fn (BusinessUnit $unit): bool => in_array($unit->unit_type, ['RETAIL', 'MANUFACTURING'], true) && $unit->branches->isNotEmpty())
            ->count();

        $quotas = $tenant ? $this->quotaService->summaryForTenant($tenant) : null;
        $canInterUnitRequisition = $tenant !== null
            && (bool) ($quotas['can_inter_unit_requisition'] ?? false)
            && $activeInventoryUnitsCount >= 2;
        $canBranchTransfer = $hasUnitWithMultipleBranches || $canInterUnitRequisition;

        // Filter organization view for single-branch non-TA, non-Deputy staff without mutating $units
        $visibleUnits = ($isTenantAdmin || $activeDeputy !== null)
            ? $units
            : $units->map(static function (BusinessUnit $unit) use ($user): ?BusinessUnit {
                $filtered = $unit->branches->where('id', $user->branch_id)->values();
                if ($filtered->isEmpty()) {
                    return null;
                }
                $scopedUnit = clone $unit;
                $scopedUnit->setRelation('branches', $filtered);

                return $scopedUnit;
            })->filter()->values();

        $trialDaysLeft = null;
        if ($tenant !== null && $tenant->status === 'TRIAL' && $tenant->trial_ends_at !== null) {
            $trialDaysLeft = max(0, (int) now()->diffInDays($tenant->trial_ends_at, false));
        }

        return [
            'user' => [
                'id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'full_name' => $user->full_name,
                'email' => $user->email,
                'phone_number' => $user->phone_number,
                'staff_id' => $user->staff_id,
                'username' => $user->username,
                'is_mfa_enabled' => $user->is_mfa_enabled,
                'is_tenant_admin' => $isTenantAdmin,
                'has_export_permission' => $user->has_export_permission,
                'has_online_pin' => ! empty($user->online_pin_hash),
                'has_pos_pin' => ! empty($user->pos_pin_hash),
                'has_avatar' => ! empty($user->avatar_data_url),
                'avatar_data_url' => $user->avatar_data_url,
                'avatar_updated_at' => $user->avatar_updated_at?->toIso8601String(),
                'requires_signature' => $this->signaturePolicy->userRequiresSignature($user, $activeDeputy !== null, $permissionCodes),
                'has_signature' => ! empty($user->signature_data_url),
                'signature_data_url' => $user->signature_data_url,
                'signature_updated_at' => $user->signature_updated_at?->toIso8601String(),
                'quick_nav_slots' => is_array($user->quick_nav_slots) ? array_values($user->quick_nav_slots) : null,
                'force_change_credentials' => $user->force_change_credentials,
                'acting_as_bm_branch_id' => $user->acting_as_bm_branch_id,
                'context_version' => $user->context_version,
                'roles' => $user->roleCodes(),
                'permissions' => $permissionCodes,
                'task_markers' => $taskMarkers,
                'branch' => $user->branch ? [
                    'id' => $user->branch->id,
                    'business_unit_id' => $user->branch->business_unit_id,
                    'code' => $user->branch->code,
                    'name' => $user->branch->name,
                    'address' => $user->branch->address,
                    'phone_number' => $user->branch->phone_number,
                    'timezone' => $user->branch->timezone,
                    'active_modules' => $user->branch->active_modules ?? [],
                ] : null,
            ],
            'deputy' => $activeDeputy ? [
                'id' => $activeDeputy->id,
                'starts_at' => $activeDeputy->starts_at?->toIso8601String(),
                'ends_at' => $activeDeputy->ends_at?->toIso8601String(),
                'grant_payroll_final' => $activeDeputy->grant_payroll_final,
                'grant_bank_settlement' => $activeDeputy->grant_bank_settlement,
                'delegator_name' => $activeDeputy->delegator?->full_name,
            ] : null,
            'tenant' => $tenant ? [
                'id' => $tenant->id,
                'legal_name' => $tenant->legal_name,
                'display_name' => $tenant->display_name,
                'logo_data_url' => $tenant->logo_data_url,
                'logo_updated_at' => $tenant->logo_updated_at?->toIso8601String(),
                'slug' => $tenant->slug,
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'status' => $tenant->status,
                'subscription_tier' => $tenant->subscription_tier,
                'default_timezone' => $tenant->default_timezone,
                'onboarding_step' => $tenant->onboarding_step,
                'total_onboarding_steps' => $tenant->totalOnboardingSteps(),
                'onboarding_completed_at' => $tenant->onboarding_completed_at?->toIso8601String(),
                'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                'trial_days_left' => $trialDaysLeft,
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'pin_cooling_ends_at' => $tenant->pin_cooling_ends_at?->toIso8601String(),
                'is_pin_cooling_active' => $tenant->isPinCoolingActive(),
                'has_sample_data' => $tenant->has_sample_data,
                'quotas' => $quotas,
            ] : null,
            'organization' => [
                'business_units' => $visibleUnits->map(static fn (BusinessUnit $unit): array => [
                    'id' => $unit->id,
                    'name' => $unit->name,
                    'brand_name' => $unit->brand_name,
                    'logo_data_url' => $unit->logo_data_url,
                    'logo_updated_at' => $unit->logo_updated_at?->toIso8601String(),
                    'unit_type' => $unit->unit_type,
                    'status' => $unit->status,
                    'branches' => $unit->branches->map(static fn ($branch): array => [
                        'id' => $branch->id,
                        'business_unit_id' => $branch->business_unit_id,
                        'code' => $branch->code,
                        'name' => $branch->name,
                        'address' => $branch->address,
                        'phone_number' => $branch->phone_number,
                        'timezone' => $branch->timezone,
                        'tax_scheme' => $branch->tax_scheme,
                        'active_modules' => $branch->active_modules ?? [],
                        'active_roles' => $branch->active_roles ?? [],
                        'status' => $branch->status,
                    ])->values()->all(),
                ])->values()->all(),
                'ddns' => [
                    'can_branch_transfer' => $canBranchTransfer,
                    'can_inter_unit_requisition' => $canInterUnitRequisition,
                    'active_inventory_units_count' => $activeInventoryUnitsCount,
                    'union_active_modules' => $unionActiveModules,
                    'branch_has_hr_or_accountant' => $user->branch_id !== null
                        ? $this->roleDirectory->hasActiveHrOrAccountant($user->tenant_id, $user->branch_id)
                        : true,
                ],
            ],
            'connection' => $context->connectionName(),
            'is_support_session' => $context->isSupportSession(),
            'support_staff_name' => $context->supportStaffName(),
            'support_session_expires_at' => $context->isSupportSession() && request()->hasSession()
                ? data_get(request()->session()->get('support_session'), 'expires_at')
                : null,
        ];
    }
}
