<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\PlatformUser;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces internal platform RBAC roles on admin.japra.com (Tech 06 §1, PRD 15 §2).
 */
class EnsurePlatformRole
{
    public function handle(Request $request, Closure $next, string ...$allowedRoles): Response
    {
        $platformUser = $request->attributes->get('platform_user');

        if (! $platformUser instanceof PlatformUser) {
            return response()->json([
                'error' => 'PLATFORM_UNAUTHENTICATED',
                'message' => 'Platform authentication required.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if ($allowedRoles !== [] && ! in_array($platformUser->platform_role, $allowedRoles, true)) {
            return response()->json([
                'error' => 'PLATFORM_ROLE_FORBIDDEN',
                'message' => 'Your internal platform role does not have access to this resource.',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}

