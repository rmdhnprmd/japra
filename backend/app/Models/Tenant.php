<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class Tenant extends Model
{
    use HasUuids;

    protected $table = 'tenants';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'legal_name',
        'display_name',
        'slug',
        'entity_type',
        'sod_profile',
        'subscription_tier',
        'selected_plan_intent',
        'billing_cycle',
        'status',
        'default_timezone',
        'tax_id_vault_ref',
        'is_pkp',
        'inventory_valuation_method',
        'auditor_email',
        'auditor_email_status',
        'auditor_verification_code_hash',
        'auditor_verification_expires_at',
        'auditor_email_verified_at',
        'auditor_pending_email',
        'auditor_rotation_effective_at',
        'auditor_rotation_cancel_token_hash',
        'single_owner_override_enabled',
        'pin_cooling_ends_at',
        'is_single_approver_mode',
        'has_sample_data',
        'onboarding_step',
        'onboarding_completed_at',
        'trial_ends_at',
        'subscription_started_at',
        'current_period_start',
        'current_period_end',
        'grace_period_started_at',
        'last_dunning_at',
        'dunning_level',
        'has_ever_paid',
        'suspended_at',
        'hard_suspended_at',
        'purge_scheduled_at',
        'cold_storage_archive_ref',
        'contract_quota_overrides',
        'logo_data_url',
        'logo_updated_at',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_pkp' => 'boolean',
            'is_single_approver_mode' => 'boolean',
            'has_sample_data' => 'boolean',
            'single_owner_override_enabled' => 'boolean',
            'has_ever_paid' => 'boolean',
            'onboarding_step' => 'integer',
            'dunning_level' => 'integer',
            'contract_quota_overrides' => 'array',
            'pin_cooling_ends_at' => 'datetime',
            'auditor_verification_expires_at' => 'datetime',
            'auditor_email_verified_at' => 'datetime',
            'auditor_rotation_effective_at' => 'datetime',
            'onboarding_completed_at' => 'datetime',
            'trial_ends_at' => 'datetime',
            'subscription_started_at' => 'datetime',
            'current_period_start' => 'datetime',
            'current_period_end' => 'datetime',
            'grace_period_started_at' => 'datetime',
            'last_dunning_at' => 'datetime',
            'suspended_at' => 'datetime',
            'hard_suspended_at' => 'datetime',
            'purge_scheduled_at' => 'datetime',
            'logo_updated_at' => 'datetime',
        ];
    }

    public function businessUnits(): HasMany
    {
        return $this->hasMany(BusinessUnit::class, 'tenant_id');
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class, 'tenant_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'tenant_id');
    }

    public function roles(): HasMany
    {
        return $this->hasMany(Role::class, 'tenant_id');
    }

    public function approvalRules(): HasMany
    {
        return $this->hasMany(ApprovalRule::class, 'tenant_id');
    }

    public function isPinCoolingActive(): bool
    {
        return $this->pin_cooling_ends_at !== null && $this->pin_cooling_ends_at->isFuture();
    }

    public function totalOnboardingSteps(): int
    {
        return $this->is_single_approver_mode ? 6 : 7;
    }
}
