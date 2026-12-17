<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\DeputyAssignment;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Declarative route-level RBAC permission middleware for operational tenant routes (L2-SEC-01).
 * Must execute after TenantScope so PostgreSQL RLS tenant context is active.
 */
class RequirePermission
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return response()->json([
                'error' => 'TENANT_AUTH_REQUIRED',
                'message' => 'A valid tenant session is required.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $requiredPermissions = [];
        foreach ($permissions as $permissionGroup) {
            foreach (explode(',', $permissionGroup) as $permission) {
                $code = trim($permission);
                if ($code !== '') {
                    $requiredPermissions[] = $code;
                }
            }
        }
        $requiredPermissions = array_values(array_unique($requiredPermissions));

        if ($requiredPermissions === []) {
            return $this->forbiddenResponse($request, $user, $requiredPermissions);
        }

        $user->loadMissing('roles');

        // Preserve canonical Tenant Admin SoD handling (View-Only / Acting-as-BM / Trial) inside controllers & OperationalAccessGuard
        if ($user->isTenantAdmin()) {
            return $next($request);
        }

        if ($this->accessGuard->hasAnyPermission($user, $requiredPermissions)) {
            return $next($request);
        }

        // Active temporary Deputy assignments inherit Level-1 branch approval eligibility (subject to COI checks downstream)
        if (in_array('approvals.approve_level1', $requiredPermissions, true) && $this->hasActiveDeputyAssignment($user)) {
            return $next($request);
        }

        return $this->forbiddenResponse($request, $user, $requiredPermissions);
    }

    private function hasActiveDeputyAssignment(User $user): bool
    {
        return DeputyAssignment::query()
            ->where('tenant_id', $user->tenant_id)
            ->where('deputy_user_id', $user->id)
            ->currentlyActive()
            ->exists();
    }

    /**
     * @param  list<string>  $requiredPermissions
     */
    private function forbiddenResponse(Request $request, User $user, array $requiredPermissions): Response
    {
        $this->auditLogger->logTenantEvent(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            actorId: $user->id,
            eventType: 'RBAC_FORBIDDEN',
            targetType: 'http_request',
            auditMetadata: [
                'method' => $request->method(),
                'path' => $request->path(),
                'required_permissions' => $requiredPermissions,
                'roles' => $user->roleCodes(),
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'error' => 'INSUFFICIENT_PERMISSION',
            'message' => 'Your role does not have permission to perform this action.',
        ], Response::HTTP_FORBIDDEN);
    }
}
