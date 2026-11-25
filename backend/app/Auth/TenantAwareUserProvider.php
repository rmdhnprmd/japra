<?php

declare(strict_types=1);

namespace App\Auth;

use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Auth\EloquentUserProvider;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/**
 * Resolves authenticated tenant Users safely under PostgreSQL FORCE ROW LEVEL SECURITY
 * during the Authenticate middleware stage (which runs BEFORE TenantScope).
 */
class TenantAwareUserProvider extends EloquentUserProvider
{
    public function retrieveById($identifier): ?Authenticatable
    {
        if (! is_string($identifier) || $identifier === '') {
            return null;
        }

        $tenantId = $this->resolveTenantIdForUser($identifier);
        if ($tenantId === null) {
            return null;
        }

        return $this->loadUserWithinTenantTransaction($tenantId, static function () use ($identifier): ?User {
            return User::on('pgsql_write')
                ->withoutGlobalScope('tenant')
                ->with(['roles', 'tenant', 'branch'])
                ->find($identifier);
        });
    }

    public function retrieveByToken($identifier, #[SensitiveParameter] $token): ?Authenticatable
    {
        $user = $this->retrieveById($identifier);
        if (! $user instanceof User) {
            return null;
        }

        $rememberToken = $user->getRememberToken();

        return $rememberToken && hash_equals($rememberToken, (string) $token) ? $user : null;
    }

    private function resolveTenantIdForUser(string $userId): ?string
    {
        $contextTenantId = app(TenantContext::class)->tenantId();
        if ($contextTenantId !== null) {
            return $contextTenantId;
        }

        $request = request();
        if ($request->hasSession()) {
            $sessionTenantId = $request->session()->get('auth_tenant_id');
            if (is_string($sessionTenantId) && $sessionTenantId !== '') {
                return $sessionTenantId;
            }
        }

        $row = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select(['tenant_id'])
            ->where('id', $userId)
            ->first();

        return $row?->tenant_id !== null ? (string) $row->tenant_id : null;
    }

    /**
     * @param  callable(): ?User  $loader
     */
    private function loadUserWithinTenantTransaction(string $tenantId, callable $loader): ?User
    {
        $conn = DB::connection('pgsql_write');

        if ($conn->transactionLevel() > 0) {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            return $loader();
        }

        return $conn->transaction(static function () use ($conn, $tenantId, $loader): ?User {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            return $loader();
        });
    }
}

