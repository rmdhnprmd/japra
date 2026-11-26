<?php

declare(strict_types=1);

use App\Http\Middleware\AuthenticatePlatform;
use App\Http\Middleware\EnforceIdempotency;
use App\Http\Middleware\EnsureAdminHost;
use App\Http\Middleware\EnsurePlatformRole;
use App\Http\Middleware\EnsureTenantAdmin;
use App\Http\Middleware\EnsureWorkspaceStatus;
use App\Http\Middleware\ResolveHostSessionCookie;
use App\Http\Middleware\TenantScope;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Session\Middleware\StartSession;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Canonical Laravel middleware priority (Tech 04 §3):
        // ResolveHostSessionCookie -> StartSession -> Authenticate -> TenantScope -> SubstituteBindings
        $middleware->priority([
            ResolveHostSessionCookie::class,
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
            Authenticate::class,
            AuthenticatePlatform::class,
            TenantScope::class,
            SubstituteBindings::class,
        ]);

        // Prepend ResolveHostSessionCookie & stateful session support to API routes
        $middleware->prependToGroup('api', [
            ResolveHostSessionCookie::class,
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
        ]);

        $middleware->prependToGroup('web', [
            ResolveHostSessionCookie::class,
        ]);

        $middleware->alias([
            'tenant.scope' => TenantScope::class,
            'tenant.admin' => EnsureTenantAdmin::class,
            'workspace.status' => EnsureWorkspaceStatus::class,
            'idempotent' => EnforceIdempotency::class,
            'platform.host' => EnsureAdminHost::class,
            'platform.auth' => AuthenticatePlatform::class,
            'platform.role' => EnsurePlatformRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
