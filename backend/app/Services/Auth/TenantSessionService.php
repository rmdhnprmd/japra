<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Connection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\DB;
use Sentry\Laravel\Integration as SentryIntegration;
use Sentry\State\Scope;

/**
 * Shared pre-middleware tenant RLS transaction runner and stateful Host-Only session establishment
 * for Tenant Portal authentication flows (PRD 12 §2.1 & Tech 04 §3).
 */
final class TenantSessionService
{
    /**
     * Executes a callback inside a short FORCE-RLS transaction scoped to the given tenant.
     *
     * @template T
     *
     * @param  callable(Connection): T  $callback
     * @return T
     */
    public function runAsTenant(string $tenantId, callable $callback, string $connection = 'pgsql_write'): mixed
    {
        $conn = DB::connection($connection);
        $previousTenantId = Context::get('tenant_id');
        Context::add('tenant_id', $tenantId);

        if (class_exists(SentryIntegration::class)) {
            SentryIntegration::configureScope(static function (Scope $scope) use ($tenantId): void {
                $scope->setTag('tenant_id', $tenantId);
            });
        }

        try {
            return $conn->transaction(static function () use ($conn, $tenantId, $callback): mixed {
                $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

                return $callback($conn);
            });
        } finally {
            if (is_string($previousTenantId) && $previousTenantId !== '') {
                Context::add('tenant_id', $previousTenantId);
            } else {
                Context::forget('tenant_id');
            }
        }
    }

    /**
     * Loads a User (with roles & branch) and Tenant under FORCE RLS on pgsql_write.
     *
     * @return array{0: ?User, 1: ?Tenant}
     */
    public function loadTenantUser(string $tenantId, string $userId): array
    {
        return $this->runAsTenant($tenantId, static function () use ($tenantId, $userId): array {
            $user = User::on('pgsql_write')
                ->withoutGlobalScope('tenant')
                ->with(['roles', 'branch'])
                ->find($userId);

            $tenant = Tenant::on('pgsql_write')->find($tenantId);

            return [$user, $tenant];
        });
    }

    public function establishSession(Request $request, User $user, Tenant $tenant, bool $remember = false): void
    {
        Auth::guard('web')->login($user, $remember);
        $request->session()->regenerate();
        $request->session()->put('auth_tenant_id', $tenant->id);
        $request->session()->put('auth_context_version', (int) $user->context_version);
        $request->session()->put('tenant_last_activity_at', now()->toIso8601String());
        $request->session()->put('auth_session_issued_at', microtime(true));
        $request->session()->forget(['mfa_pending', 'mfa_setup_pending']);
    }

    /**
     * Revokes all active stateful sessions (DB + cache/Redis) and Sanctum personal access tokens for a user.
     */
    public function revokeAllUserSessions(string $userId): void
    {
        $conn = DB::connection('pgsql_write');
        $conn->table('sessions')->where('user_id', $userId)->delete();
        $conn->table('personal_access_tokens')->where('tokenable_id', $userId)->delete();

        Cache::put("auth:session_revoked_at:{$userId}", microtime(true), now()->addDays(35));
    }
}
