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
        'status',
        'default_timezone',
        'tax_id_vault_ref',
        'is_pkp',
        'auditor_email',
        'auditor_email_status',
        'pin_cooling_ends_at',
        'is_single_approver_mode',
        'has_sample_data',
        'onboarding_step',
        'onboarding_completed_at',
        'trial_ends_at',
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
            'onboarding_step' => 'integer',
            'pin_cooling_ends_at' => 'datetime',
            'onboarding_completed_at' => 'datetime',
            'trial_ends_at' => 'datetime',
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

