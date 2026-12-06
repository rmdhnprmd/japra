<?php

declare(strict_types=1);

namespace App\Models\Sanctum;

use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken as SanctumPersonalAccessToken;

/**
 * Pins personal_access_tokens to pgsql_write with debounced last_used_at updates
 * so GET requests running on pgsql_read (SET LOCAL TRANSACTION READ ONLY) never
 * trigger SQLSTATE 25006, and resolves tokenable Users safely under FORCE RLS.
 */
class PersonalAccessToken extends SanctumPersonalAccessToken
{
    protected $connection = 'pgsql_write';

    /**
     * @param  array<string, mixed>  $options
     */
    public function save(array $options = []): bool
    {
        $dirty = $this->getDirty();

        // Debounce last_used_at writes (60s window) and keep writes pinned to pgsql_write
        if (
            $this->exists
            && count($dirty) === 1
            && array_key_exists('last_used_at', $dirty)
            && $this->getOriginal('last_used_at') !== null
            && $this->getOriginal('last_used_at')->diffInSeconds(now()) < 60
        ) {
            return true;
        }

        $this->setConnection('pgsql_write');

        return parent::save($options);
    }

    /**
     * Resolve tokenable under FORCE ROW LEVEL SECURITY before TenantScope runs.
     */
    public function getTokenableAttribute(): mixed
    {
        if ($this->relationLoaded('tokenable')) {
            return $this->getRelation('tokenable');
        }

        if ($this->tokenable_type === User::class && app(TenantContext::class)->tenantId() === null) {
            $lookup = DB::connection('pgsql_auth_lookup')
                ->table('users')
                ->select(['id', 'tenant_id'])
                ->where('id', $this->tokenable_id)
                ->first();

            if ($lookup === null) {
                return null;
            }

            $user = DB::connection('pgsql_write')->transaction(function () use ($lookup): ?User {
                DB::connection('pgsql_write')->statement(
                    "SELECT set_config('app.current_tenant_id', ?, true)",
                    [$lookup->tenant_id]
                );

                $resolved = User::on('pgsql_write')->find($lookup->id);
                $resolved?->setConnection(null);

                return $resolved;
            });

            $this->setRelation('tokenable', $user);

            return $user;
        }

        return $this->getRelationValue('tokenable');
    }
}
