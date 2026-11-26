<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Dynamically configures Host-Only session cookies per subdomain BEFORE StartSession
 * and prevents cross-subdomain session leakage & CDN cache poisoning (Tech 04 §3, Tech 06 §2.3).
 */
class ResolveHostSessionCookie
{
    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower($request->getHost());
        /** @var list<string> $trustedHosts */
        $trustedHosts = config('app.trusted_hosts', []);

        if ($trustedHosts !== [] && ! in_array($host, $trustedHosts, true)) {
            return response()->json([
                'error' => 'INVALID_HOST',
                'message' => 'Request host header is not in the trusted hosts allowlist.',
            ], Response::HTTP_BAD_REQUEST);
        }

        /** @var list<string> $adminHosts */
        $adminHosts = config('japra.hosts.admin', []);
        $isAdminHost = in_array($host, $adminHosts, true);

        /** @var list<string> $posHosts */
        $posHosts = config('japra.hosts.pos', []);
        $origin = strtolower((string) $request->headers->get('Origin', ''));
        $referer = strtolower((string) $request->headers->get('Referer', ''));
        $surfaceHeader = strtolower((string) $request->header('X-Japra-Surface', ''));
        $isPosSurface = $surfaceHeader === 'pos'
            || in_array($host, $posHosts, true)
            || str_contains($origin, ':3001')
            || str_contains($referer, ':3001')
            || str_contains($origin, 'pos.japra.');

        $cookieName = $isAdminHost
            ? (string) config('japra.cookies.admin', 'japra_admin_session')
            : ($isPosSurface
                ? (string) config('japra.cookies.pos', 'japra_pos_session')
                : (string) config('japra.cookies.erp', 'japra_erp_session'));

        $sameSite = $isAdminHost ? 'strict' : 'lax';
        $lifetime = $isAdminHost
            ? (int) config('japra.idle_timeout_minutes.platform', 15)
            : (int) config('japra.idle_timeout_minutes.staff', 120);

        config([
            'session.cookie' => $cookieName,
            'session.domain' => null,
            'session.http_only' => true,
            'session.same_site' => $sameSite,
            'session.lifetime' => $lifetime,
        ]);

        // Ensure long-running FrankenPHP/Octane workers use the resolved cookie name without dropping in-memory test sessions
        if (app()->bound('session')) {
            if (config('session.driver') === 'array') {
                app('session')->driver()->setName($cookieName);
            } else {
                app('session')->forgetDrivers();
            }
        }

        /** @var Response $response */
        $response = $next($request);

        if ($request->is('api/*')) {
            $response->headers->set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
            $response->headers->set('Pragma', 'no-cache');
        }

        $response->headers->set('X-Japra-Session-Cookie', $cookieName);

        return $response;
    }

    public function terminate(Request $request, Response $response): void
    {
        config([
            'session.cookie' => (string) config('japra.cookies.erp', 'japra_erp_session'),
            'session.domain' => null,
            'session.http_only' => true,
            'session.same_site' => 'lax',
            'session.lifetime' => (int) config('japra.idle_timeout_minutes.staff', 120),
        ]);

        if (app()->bound('session')) {
            if (config('session.driver') === 'array') {
                app('session')->driver()->setName((string) config('japra.cookies.erp', 'japra_erp_session'));
            } else {
                app('session')->forgetDrivers();
            }
        }

        if (app()->bound('auth')) {
            app('auth')->forgetGuards();
        }
    }
}
