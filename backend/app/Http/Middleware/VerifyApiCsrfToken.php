<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;

/**
 * Enforces X-XSRF-TOKEN / CSRF validation for cookie-authenticated /api/* mutations (L2-NET-02),
 * while explicitly exempting signed webhooks, Bearer/DPoP stateless API clients, and pre-auth endpoints.
 */
class VerifyApiCsrfToken extends PreventRequestForgery
{
    /**
     * Explicit exemptions for non-cookie signed webhooks, pre-session auth endpoints, and public routes.
     *
     * @var array<int, string>
     */
    protected $except = [
        'api/webhooks/xendit',
        'api/webhooks/channels/*',
        'api/public/*',
        'api/auth/signup',
        'api/auth/login/email',
        'api/auth/login/staff',
        'api/auth/forgot-password',
        'api/auth/reset-password',
        'api/auth/exchange-handoff',
        'api/auth/exchange-support-handoff',
        'api/pos/auth/exchange-handoff',
        'api/platform/auth/login',
    ];

    /**
     * @param  Request  $request
     * @return mixed
     */
    public function handle($request, Closure $next)
    {
        if (
            trim((string) $request->bearerToken()) !== ''
            || $request->is('api/webhooks/*')
        ) {
            return $next($request);
        }

        if (! $request->hasSession()) {
            return $next($request);
        }

        return parent::handle($request, $next);
    }

    /**
     * Require explicit CSRF token verification instead of trusting Sec-Fetch-Site alone.
     *
     * @param  Request  $request
     */
    protected function hasValidOrigin($request): bool
    {
        return false;
    }

    protected function runningUnitTests(): bool
    {
        if ((bool) config('japra.enforce_csrf_in_tests', false)) {
            return false;
        }

        return parent::runningUnitTests();
    }
}
