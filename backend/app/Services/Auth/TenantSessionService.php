<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Connection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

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

        return $conn->transaction(static function () use ($conn, $tenantId, $callback): mixed {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            return $callback($conn);
        });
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
        $request->session()->forget(['mfa_pending', 'mfa_setup_pending']);
    }
}

