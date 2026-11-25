<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\SecurityAuditLogger;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Restricts exclusive Workspace & System routes to Tenant Admin / Co-Admin (PRD 14 §1 & PRD 16).
 */
class EnsureTenantAdmin
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return response()->json([
                'error' => 'TENANT_AUTH_REQUIRED',
                'message' => 'A valid tenant session is required.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $user->loadMissing('roles');

        if (! $user->isTenantAdmin()) {
            $this->auditLogger->logTenantEvent(
                tenantId: $user->tenant_id,
                branchId: $user->branch_id,
                actorId: $user->id,
                eventType: 'RBAC_FORBIDDEN',
                targetType: 'http_request',
                auditMetadata: [
                    'method' => $request->method(),
                    'path' => $request->path(),
                    'roles' => $user->roleCodes(),
                ],
                ipAddress: $request->ip(),
            );

            return response()->json([
                'error' => 'TENANT_ADMIN_REQUIRED',
                'message' => 'This workspace management action is restricted exclusively to Tenant Admin or Co-Admin.',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}

