<?php

declare(strict_types=1);

use App\Exceptions\DomainBlockException;
use App\Http\Middleware\AuthenticatePlatform;
use App\Http\Middleware\CorrelationIdMiddleware;
use App\Http\Middleware\EnforceIdempotency;
use App\Http\Middleware\EnsureAdminHost;
use App\Http\Middleware\EnsurePlatformRole;
use App\Http\Middleware\EnsureTenantAdmin;
use App\Http\Middleware\EnsureWorkspaceStatus;
use App\Http\Middleware\RequirePermission;
use App\Http\Middleware\ResolveHostSessionCookie;
use App\Http\Middleware\SecurityHeadersMiddleware;
use App\Http\Middleware\TenantScope;
use App\Http\Middleware\VerifyApiCsrfToken;
use App\Http\Middleware\VerifyTurnstile;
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
use Sentry\Laravel\Integration as SentryIntegration;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withBroadcasting(
        __DIR__.'/../routes/channels.php',
        [
            'middleware' => [
                ResolveHostSessionCookie::class,
                EncryptCookies::class,
                AddQueuedCookiesToResponse::class,
                StartSession::class,
                VerifyApiCsrfToken::class,
                'auth:sanctum,web',
                'tenant.scope',
                'workspace.status',
            ],
        ],
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $rawTrustedProxies = trim((string) env(
            'TRUSTED_PROXIES',
            '127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16',
        ));
        $trustedProxies = ($rawTrustedProxies === '*' || $rawTrustedProxies === '**')
            ? $rawTrustedProxies
            : array_values(array_filter(array_map(
                static fn (string $proxy): string => trim($proxy),
                explode(',', $rawTrustedProxies),
            )));

        if ($trustedProxies !== [] && $trustedProxies !== '') {
            $middleware->trustProxies(
                at: $trustedProxies,
                headers: Request::HEADER_X_FORWARDED_FOR
                    | Request::HEADER_X_FORWARDED_HOST
                    | Request::HEADER_X_FORWARDED_PORT
                    | Request::HEADER_X_FORWARDED_PROTO
                    | Request::HEADER_X_FORWARDED_PREFIX
                    | Request::HEADER_X_FORWARDED_AWS_ELB,
            );
        }

        $middleware->prepend(CorrelationIdMiddleware::class);
        $middleware->append(SecurityHeadersMiddleware::class);

        // Canonical Laravel middleware priority (Tech 04 §3):
        // ResolveHostSessionCookie -> StartSession -> VerifyApiCsrfToken -> Authenticate -> TenantScope -> SubstituteBindings
        $middleware->priority([
            ResolveHostSessionCookie::class,
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
            VerifyApiCsrfToken::class,
            Authenticate::class,
            AuthenticatePlatform::class,
            TenantScope::class,
            EnsureWorkspaceStatus::class,
            RequirePermission::class,
            SubstituteBindings::class,
        ]);

        // Prepend ResolveHostSessionCookie & stateful session + CSRF protection to API routes
        $middleware->prependToGroup('api', [
            ResolveHostSessionCookie::class,
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
            VerifyApiCsrfToken::class,
        ]);

        $useRedisRateLimiter = env('CACHE_STORE', 'database') === 'redis'
            || env('RATE_LIMIT_DRIVER', 'cache') === 'redis';
        $middleware->throttleApi('api-tiered', redis: $useRedisRateLimiter);
        if ($useRedisRateLimiter) {
            $middleware->throttleWithRedis();
        }

        $middleware->prependToGroup('web', [
            ResolveHostSessionCookie::class,
        ]);

        $middleware->alias([
            'tenant.scope' => TenantScope::class,
            'tenant.admin' => EnsureTenantAdmin::class,
            'workspace.status' => EnsureWorkspaceStatus::class,
            'permission' => RequirePermission::class,
            'idempotent' => EnforceIdempotency::class,
            'platform.host' => EnsureAdminHost::class,
            'platform.auth' => AuthenticatePlatform::class,
            'platform.role' => EnsurePlatformRole::class,
            'turnstile' => VerifyTurnstile::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        SentryIntegration::handles($exceptions);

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

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if ((! $request->is('api/*') && ! $request->expectsJson()) || $e->getStatusCode() !== 419) {
                return null;
            }

            return response()->json([
                'error' => 'CSRF_TOKEN_MISMATCH',
                'message' => 'CSRF token mismatch. Please refresh and try again.',
            ], 419);
        });

        $exceptions->render(function (TokenMismatchException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'error' => 'CSRF_TOKEN_MISMATCH',
                'message' => 'CSRF token mismatch. Please refresh and try again.',
            ], 419);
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
