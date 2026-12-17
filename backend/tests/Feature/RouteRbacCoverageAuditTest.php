<?php

declare(strict_types=1);

use App\Services\Rbac\PermissionCatalog;
use Illuminate\Routing\Route as LaravelRoute;
use Illuminate\Support\Facades\Route;

test('100% of operational API routes declare valid permission middleware and security guards (L2-SEC-01 & L2-NET-04)', function (): void {
    $catalog = PermissionCatalog::indexed();
    $routes = Route::getRoutes()->getRoutes();

    $publicAllowlist = [
        'api/health',
        'api/pos/auth/exchange-handoff',
    ];

    $selfServicePrefixes = [
        'api/notifications',
        'api/profile/security',
    ];

    $checkedCount = 0;
    $failures = [];

    foreach ($routes as $route) {
        if (! $route instanceof LaravelRoute) {
            continue;
        }

        $uri = ltrim($route->uri(), '/');
        if (! str_starts_with($uri, 'api/')) {
            continue;
        }

        $checkedCount++;
        /** @var list<string> $middlewares */
        $middlewares = array_values(array_map('strval', $route->gatherMiddleware()));

        // 1. Public health/webhook/auth endpoints
        if (str_starts_with($uri, 'api/public/')) {
            $hasTier0Throttle = collect($middlewares)->contains(
                static fn (string $m): bool => str_starts_with($m, 'throttle:tier0-public'),
            );
            if (! $hasTier0Throttle) {
                $failures[] = "{$uri} missing throttle:tier0-public*";
            }
            if ($uri === 'api/public/demo-requests' && ! in_array('turnstile', $middlewares, true)) {
                $failures[] = "{$uri} missing turnstile middleware";
            }

            continue;
        }

        if (in_array($uri, ['api/webhooks/xendit', 'api/webhooks/xendit/disbursements'], true)) {
            if (! in_array('throttle:xendit-webhook', $middlewares, true)) {
                $failures[] = "{$uri} missing throttle:xendit-webhook";
            }

            continue;
        }

        if (str_starts_with($uri, 'api/webhooks/channels/')) {
            if (! in_array('throttle:channel-webhooks', $middlewares, true)) {
                $failures[] = "{$uri} missing throttle:channel-webhooks";
            }

            continue;
        }

        if (in_array($uri, $publicAllowlist, true)) {
            if ($uri === 'api/pos/auth/exchange-handoff' && ! in_array('throttle:auth-strict', $middlewares, true)) {
                $failures[] = "{$uri} missing throttle:auth-strict";
            }

            continue;
        }

        if (str_starts_with($uri, 'api/auth/')) {
            $isAuthedAuthRoute = in_array('auth:sanctum,web', $middlewares, true);
            if ($isAuthedAuthRoute) {
                if (! in_array('tenant.scope', $middlewares, true)) {
                    $failures[] = "{$uri} missing tenant.scope";
                }
            } else {
                if (! in_array('throttle:auth-strict', $middlewares, true)) {
                    $failures[] = "{$uri} missing throttle:auth-strict";
                }
                if (
                    in_array($uri, [
                        'api/auth/signup',
                        'api/auth/login/email',
                        'api/auth/login/staff',
                        'api/auth/forgot-password',
                        'api/auth/reset-password',
                    ], true)
                    && ! in_array('turnstile', $middlewares, true)
                ) {
                    $failures[] = "{$uri} missing turnstile middleware";
                }
            }

            continue;
        }

        // 2. Platform Console routes
        if (str_starts_with($uri, 'api/platform/')) {
            if (! in_array('platform.host', $middlewares, true)) {
                $failures[] = "{$uri} missing platform.host";
            }

            if (in_array($uri, ['api/platform/auth/login', 'api/platform/auth/mfa/verify', 'api/platform/auth/mfa/activate'], true)) {
                if (! in_array('throttle:auth-strict', $middlewares, true)) {
                    $failures[] = "{$uri} missing throttle:auth-strict";
                }
                if ($uri === 'api/platform/auth/login' && ! in_array('turnstile', $middlewares, true)) {
                    $failures[] = "{$uri} missing turnstile middleware";
                }

                continue;
            }

            if (! in_array('platform.auth', $middlewares, true)) {
                $failures[] = "{$uri} missing platform.auth";
            }

            if (! str_starts_with($uri, 'api/platform/auth/')) {
                $hasPlatformRole = collect($middlewares)->contains(
                    static fn (string $m): bool => str_starts_with($m, 'platform.role:'),
                );
                if (! $hasPlatformRole) {
                    $failures[] = "{$uri} missing platform.role middleware";
                }
            }

            continue;
        }

        // 3. Tenant Admin exclusive routes (onboarding, workspace governance)
        if (str_starts_with($uri, 'api/onboarding/') || str_starts_with($uri, 'api/workspace/')) {
            foreach (['auth:sanctum,web', 'tenant.scope', 'tenant.admin'] as $requiredMw) {
                if (! in_array($requiredMw, $middlewares, true)) {
                    $failures[] = "{$uri} missing {$requiredMw}";
                }
            }

            continue;
        }

        // 4. User self-service routes (notifications, profile/security)
        $isSelfService = false;
        foreach ($selfServicePrefixes as $prefix) {
            if ($uri === $prefix || str_starts_with($uri, $prefix.'/')) {
                $isSelfService = true;
                break;
            }
        }
        if ($isSelfService) {
            foreach (['auth:sanctum,web', 'tenant.scope', 'workspace.status'] as $requiredMw) {
                if (! in_array($requiredMw, $middlewares, true)) {
                    $failures[] = "{$uri} missing {$requiredMw}";
                }
            }

            continue;
        }

        // 5. All remaining tenant routes MUST have auth:sanctum,web, tenant.scope, workspace.status, AND declarative permission:*
        foreach (['auth:sanctum,web', 'tenant.scope', 'workspace.status'] as $requiredMw) {
            if (! in_array($requiredMw, $middlewares, true)) {
                $failures[] = "{$uri} missing {$requiredMw}";
            }
        }

        $permissionMiddlewares = array_values(array_filter(
            $middlewares,
            static fn (string $m): bool => str_starts_with($m, 'permission:'),
        ));

        if ($permissionMiddlewares === []) {
            $failures[] = "{$uri} missing declarative permission:* middleware";

            continue;
        }

        foreach ($permissionMiddlewares as $permMiddleware) {
            $codesRaw = substr($permMiddleware, strlen('permission:'));
            $codes = array_values(array_filter(array_map('trim', explode(',', $codesRaw))));
            if ($codes === []) {
                $failures[] = "{$uri} declares empty permission:* middleware";

                continue;
            }

            foreach ($codes as $code) {
                if (! array_key_exists($code, $catalog)) {
                    $failures[] = "{$uri} declares unknown permission code '{$code}'";
                }
            }
        }
    }

    expect($checkedCount)->toBeGreaterThan(150)
        ->and($failures)->toBe([]);
});
