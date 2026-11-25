<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Symfony\Component\Uid\Uuid;

class PlatformUser extends Authenticatable
{
    use HasUuids;

    protected $connection = 'pgsql_platform_auth';

    protected $table = 'platform_users';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'full_name',
        'email',
        'password_hash',
        'platform_role',
        'is_mfa_enabled',
        'mfa_secret',
        'mfa_recovery_codes',
        'allowed_ips',
        'status',
    ];

    /** @var list<string> */
    protected $hidden = [
        'password_hash',
        'mfa_secret',
        'mfa_recovery_codes',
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
            'mfa_recovery_codes' => 'array',
            'allowed_ips' => 'array',
        ];
    }
}

