<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces strict domain isolation for Super Admin Platform Console (admin.japra.com).
 * Rejects any platform API request sent to app.japra.com or non-admin hosts (PRD 12 §3.1).
 */
class EnsureAdminHost
{
    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower($request->getHost());
        /** @var list<string> $adminHosts */
        $adminHosts = config('japra.hosts.admin', []);

        if (! in_array($host, $adminHosts, true)) {
            return response()->json([
                'error' => 'PLATFORM_DOMAIN_ISOLATION_VIOLATION',
                'message' => 'Platform console endpoints are only accessible from the isolated admin domain.',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}

