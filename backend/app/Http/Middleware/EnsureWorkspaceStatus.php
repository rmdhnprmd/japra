<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Tenant;
use App\Models\User;
use App\Services\Sod\SodRuleEngine;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces tenant subscription lifecycle access states (PRD 02 §5.3 & PRD 16 §1.2):
 * - SUSPENDED_READ_ONLY: allows reads & exports, blocks mutations with SUBSCRIPTION_READ_ONLY_TA / _BRANCH.
 * - HARD_SUSPENDED: blocks all branch roles; restricts TA to the 4 recovery route prefixes.
 */
class EnsureWorkspaceStatus
{
    /** @var list<string> */
    private const HARD_SUSPENDED_TA_ALLOWED_PREFIXES = [
        'api/auth/me',
        'api/auth/logout',
        'api/workspace/billing',
        'api/workspace/units',
        'api/workspace/branches',
        'api/system/export',
        'api/profile/security',
        'api/pos/import-backup',
    ];

    /** @var list<string> */
    private const READ_ONLY_MUTATION_WHITELIST = [
        'api/auth/logout',
        'api/notifications',
        'api/profile/security',
        'api/workspace/billing',
        'api/pos/import-backup',
        'api/pos/heartbeat',
    ];

    public function __construct(
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return $next($request);
        }

        $tenant = Tenant::find($user->tenant_id);
        if (! $tenant instanceof Tenant) {
            return $next($request);
        }

        $path = ltrim($request->path(), '/');
        $isReadMethod = in_array(strtoupper($request->method()), ['GET', 'HEAD'], true);

        if ($tenant->status === 'HARD_SUSPENDED') {
            $user->loadMissing('roles');

            if ($path === 'api/auth/me' || $path === 'api/auth/logout') {
                return $next($request);
            }

            $isForceCloseWhileHardSuspended = preg_match('#^api/pos/devices/[^/]+/force-close-shift$#', $path) === 1;

            if (! $user->isTenantAdmin() || (! $isForceCloseWhileHardSuspended && ! $this->matchesAnyPrefix($path, self::HARD_SUSPENDED_TA_ALLOWED_PREFIXES))) {
                return $this->sodEngine->blockResponse(
                    payload: $this->sodEngine->subscriptionHardSuspended($tenant),
                    httpStatus: Response::HTTP_FORBIDDEN,
                    actor: $user,
                    targetType: 'tenant',
                    targetId: $tenant->id,
                    ipAddress: $request->ip(),
                );
            }

            return $next($request);
        }

        if ($tenant->status === 'SUSPENDED_READ_ONLY' && ! $isReadMethod) {
            // PRD 03 §6.3 item 3: Reject and Request Changes remain open for queue cleanup during Read-Only suspension
            $isApprovalCleanupAction = preg_match('#^api/approvals/[^/]+/(reject|request-changes)$#', $path) === 1;
            $isPosShiftCloseAction = preg_match('#^api/pos/(shifts/[^/]+/close|devices/[^/]+/force-close-shift)$#', $path) === 1;

            if (! $isApprovalCleanupAction && ! $isPosShiftCloseAction && ! $this->matchesAnyPrefix($path, self::READ_ONLY_MUTATION_WHITELIST)) {
                $user->loadMissing('roles');

                return $this->sodEngine->blockResponse(
                    payload: $this->sodEngine->subscriptionReadOnly($user, $tenant),
                    httpStatus: Response::HTTP_FORBIDDEN,
                    actor: $user,
                    targetType: 'tenant',
                    targetId: $tenant->id,
                    ipAddress: $request->ip(),
                );
            }
        }

        return $next($request);
    }

    /**
     * @param  list<string>  $prefixes
     */
    private function matchesAnyPrefix(string $path, array $prefixes): bool
    {
        foreach ($prefixes as $prefix) {
            if ($path === $prefix || str_starts_with($path, $prefix.'/')) {
                return true;
            }
        }

        return false;
    }
}

