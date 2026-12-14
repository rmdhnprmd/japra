<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Symfony\Component\Uid\Uuid;

#[Fillable([
    'id',
    'tenant_id',
    'branch_id',
    'full_name',
    'email',
    'phone_number',
    'username',
    'staff_id',
    'pseudonym_id',
    'password_hash',
    'online_pin_hash',
    'pos_pin_hash',
    'pos_pin_pbkdf2_hash',
    'pos_pin_pbkdf2_salt',
    'pos_pin_pbkdf2_iterations',
    'pos_pin_rotated_at',
    'pin_verifiers_version',
    'is_mfa_enabled',
    'mfa_secret',
    'mfa_recovery_codes',
    'online_pin_failed_attempts',
    'online_pin_locked_until',
    'email_verified_at',
    'last_active_at',
    'force_change_credentials',
    'has_export_permission',
    'acting_as_bm_branch_id',
    'context_version',
    'avatar_data_url',
    'avatar_updated_at',
    'signature_data_url',
    'signature_updated_at',
    'quick_nav_slots',
    'status',
])]
#[Hidden(['password_hash', 'online_pin_hash', 'pos_pin_hash', 'pos_pin_pbkdf2_hash', 'pos_pin_pbkdf2_salt', 'mfa_secret', 'mfa_recovery_codes', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use BelongsToTenant, HasApiTokens, HasFactory, HasUuids, Notifiable;

    /** @var array<string, mixed> */
    protected $attributes = [
        'context_version' => 1,
        'pin_verifiers_version' => 1,
        'is_mfa_enabled' => false,
        'status' => 'ACTIVE',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    public function getAuthPassword(): string
    {
        return (string) $this->password_hash;
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_mfa_enabled' => 'boolean',
            'force_change_credentials' => 'boolean',
            'has_export_permission' => 'boolean',
            'pin_verifiers_version' => 'integer',
            'pos_pin_pbkdf2_iterations' => 'integer',
            'context_version' => 'integer',
            'online_pin_failed_attempts' => 'integer',
            'mfa_recovery_codes' => 'array',
            'quick_nav_slots' => 'array',
            'online_pin_locked_until' => 'datetime',
            'pos_pin_rotated_at' => 'datetime',
            'email_verified_at' => 'datetime',
            'last_active_at' => 'datetime',
            'avatar_updated_at' => 'datetime',
            'signature_updated_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'role_user', 'user_id', 'role_id')
            ->withPivot('tenant_id');
    }

    /**
     * @return list<string>
     */
    public function roleCodes(): array
    {
        return $this->roles->pluck('code')->values()->all();
    }

    public function hasRole(string $code): bool
    {
        return in_array($code, $this->roleCodes(), true);
    }

    public function isTenantAdmin(): bool
    {
        return $this->hasRole('TENANT_ADMIN') || $this->hasRole('CO_ADMIN');
    }

    public function isPureCashier(): bool
    {
        $codes = $this->roleCodes();

        return $codes === ['CASHIER'];
    }

    /**
     * Filters users matching a free-text query against their full name.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeMatchingName(Builder $query, string $keyword): Builder
    {
        $trimmed = trim($keyword);
        if ($trimmed === '') {
            return $query;
        }

        return $query->where('full_name', 'ilike', '%'.addcslashes($trimmed, '%_\\').'%');
    }
}
