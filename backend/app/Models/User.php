<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Symfony\Component\Uid\Uuid;

#[Fillable([
    'tenant_id',
    'branch_id',
    'full_name',
    'email',
    'username',
    'staff_id',
    'pseudonym_id',
    'password_hash',
    'online_pin_hash',
    'pos_pin_hash',
    'pin_verifiers_version',
    'is_mfa_enabled',
    'force_change_credentials',
    'has_export_permission',
    'acting_as_bm_branch_id',
    'context_version',
    'status',
])]
#[Hidden(['password_hash', 'online_pin_hash', 'pos_pin_hash', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use BelongsToTenant, HasFactory, HasUuids, Notifiable;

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
            'context_version' => 'integer',
        ];
    }
}
