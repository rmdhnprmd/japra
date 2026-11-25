<?php

declare(strict_types=1);

namespace App\Services\Onboarding;

use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds the read payload for GET /api/onboarding/state (PRD 13).
 */
final class OnboardingStateBuilder
{
    public function __construct(
        private readonly OnboardingCatalogService $catalog,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function build(Tenant $tenant, User $user): array
    {
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $approvalRules = ApprovalRule::where('tenant_id', $tenant->id)->orderBy('transaction_type')->get();

        $invitedUsers = User::where('tenant_id', $tenant->id)
            ->where('id', '!=', $user->id)
            ->with('roles')
            ->get()
            ->map(static fn (User $staff): array => [
                'id' => $staff->id,
                'full_name' => $staff->full_name,
                'email' => $staff->email,
                'staff_id' => $staff->staff_id,
                'username' => $staff->username,
                'roles' => $staff->roleCodes(),
                'status' => $staff->status,
            ])
            ->values();

        return [
            'onboarding_step' => $tenant->onboarding_step,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'is_single_approver_mode' => $tenant->is_single_approver_mode,
            'completed' => $tenant->onboarding_completed_at !== null,
            'onboarding_completed_at' => $tenant->onboarding_completed_at?->toIso8601String(),
            'tenant' => [
                'id' => $tenant->id,
                'legal_name' => $tenant->legal_name,
                'display_name' => $tenant->display_name,
                'slug' => $tenant->slug,
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'status' => $tenant->status,
                'subscription_tier' => $tenant->subscription_tier,
                'selected_plan_intent' => $tenant->selected_plan_intent,
                'default_timezone' => $tenant->default_timezone,
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'has_online_pin' => ! empty($user->online_pin_hash),
                'has_sample_data' => $tenant->has_sample_data,
            ],
            'business_unit' => $unit ? [
                'id' => $unit->id,
                'name' => $unit->name,
                'unit_type' => $unit->unit_type,
                'catalog' => $this->catalog->catalogForUnitType($unit->unit_type),
            ] : null,
            'branch' => $branch ? [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'address' => $branch->address,
                'phone_number' => $branch->phone_number,
                'timezone' => $branch->timezone,
                'active_modules' => $branch->active_modules ?? [],
                'active_roles' => $branch->active_roles ?? [],
            ] : null,
            'approval_rules' => $approvalRules->map(static fn (ApprovalRule $rule): array => [
                'transaction_type' => $rule->transaction_type,
                'manager_limit' => $rule->manager_limit,
                'hard_cap' => $rule->hard_cap,
                'branch_sla_business_days' => $rule->branch_sla_business_days,
                'ta_sla_business_days' => $rule->ta_sla_business_days,
            ])->values(),
            'invited_staff' => $invitedUsers,
            'presets' => OnboardingCatalogService::MANAGER_LIMIT_PRESETS,
        ];
    }
}

