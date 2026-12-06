<?php

declare(strict_types=1);

use App\Exceptions\DomainBlockException;
use App\Http\Middleware\AuthenticatePlatform;
use App\Http\Middleware\EnforceIdempotency;
use App\Http\Middleware\EnsureAdminHost;
use App\Http\Middleware\EnsurePlatformRole;
use App\Http\Middleware\EnsureTenantAdmin;
use App\Http\Middleware\EnsureWorkspaceStatus;
use App\Http\Middleware\ResolveHostSessionCookie;
use App\Http\Middleware\TenantScope;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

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

        $exceptions->render(function (DomainBlockException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json($e->payload->toArray(), $e->httpStatus);
        });

        $exceptions->render(function (QueryException|PDOException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'error' => 'DATABASE_ERROR',
                'message' => 'A database error occurred while processing your request. Please try again or contact support.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        });

        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            if (
                $e instanceof HttpExceptionInterface
                || $e instanceof ValidationException
                || $e instanceof AuthenticationException
                || $e instanceof AuthorizationException
                || $e instanceof ModelNotFoundException
                || $e instanceof TokenMismatchException
                || $e instanceof DomainBlockException
            ) {
                return null;
            }

            return response()->json([
                'error' => 'INTERNAL_SERVER_ERROR',
                'message' => 'An unexpected server error occurred. Please try again later.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        });
    })->create();
