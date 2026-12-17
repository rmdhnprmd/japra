<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Attributes\RequiresPrimaryRead;
use App\Attributes\StreamedRoute;
use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use ReflectionClass;
use ReflectionMethod;
use Sentry\Laravel\Integration as SentryIntegration;
use Sentry\State\Scope;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Enforces double-layer multi-tenant isolation (Eloquent Global Scope + PostgreSQL FORCE RLS via SET LOCAL),
 * Light CQRS routing (pgsql_read vs pgsql_write + Read-After-Write stickiness), Support Session READ ONLY,
 * atomic COMMIT/ROLLBACK based on HTTP status, and Octane worker state cleanup (Tech 04 §3, Tech 06 §2.4).
 */
class TenantScope
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        // 1. Mitigate Octane worker context leaks before doing any work
        $this->tenantContext->clear();

        $user = $request->user();
        if (! $user instanceof User) {
            return response()->json([
                'error' => 'TENANT_AUTH_REQUIRED',
                'message' => 'A valid tenant workspace session is required.',
            ], Response::HTTP_FORBIDDEN);
        }

        // 1b. Enforce session revocation (after password reset) & Tenant Admin 15-minute idle timeout (L2-AUTH-01, L2-AUTH-04)
        if ($request->hasSession() && trim((string) $request->bearerToken()) === '' && Auth::guard('web')->check()) {
            $revokedAt = Cache::get("auth:session_revoked_at:{$user->id}");
            if ($revokedAt !== null) {
                $issuedAt = (float) $request->session()->get('auth_session_issued_at', 0.0);
                if ($issuedAt <= (float) $revokedAt) {
                    Log::warning('auth.session_revoked', [
                        'tenant_id' => $user->tenant_id,
                        'user_id' => $user->id,
                        'reason' => 'credentials_changed',
                    ]);

                    Auth::guard('web')->logout();
                    $request->session()->invalidate();
                    $request->session()->regenerateToken();

                    return response()->json([
                        'status' => 'error',
                        'error' => 'SESSION_REVOKED',
                        'code' => 'SESSION_REVOKED',
                        'message' => 'Your session has been revoked because your credentials were changed. Please sign in again.',
                    ], Response::HTTP_UNAUTHORIZED);
                }
            }

            $idleLimitMinutes = $user->isTenantAdmin()
                ? max(1, (int) config('japra.idle_timeout_minutes.tenant_admin', 15))
                : max(1, (int) config('japra.idle_timeout_minutes.staff', 120));

            $lastActivity = $request->session()->get('tenant_last_activity_at');
            if ($lastActivity !== null && Carbon::parse((string) $lastActivity)->addMinutes($idleLimitMinutes)->isPast()) {
                Log::warning('auth.session_idle_timeout', [
                    'tenant_id' => $user->tenant_id,
                    'user_id' => $user->id,
                    'idle_limit_minutes' => $idleLimitMinutes,
                    'is_tenant_admin' => $user->isTenantAdmin(),
                ]);

                $this->auditLogger->logTenantEvent(
                    tenantId: $user->tenant_id,
                    branchId: $user->branch_id,
                    actorId: $user->id,
                    eventType: 'SESSION_IDLE_TIMEOUT',
                    targetType: 'session',
                    targetId: $user->id,
                    auditMetadata: [
                        'idle_limit_minutes' => $idleLimitMinutes,
                        'is_tenant_admin' => $user->isTenantAdmin(),
                        'last_activity_at' => (string) $lastActivity,
                    ],
                    ipAddress: $request->ip(),
                );

                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                return response()->json([
                    'status' => 'error',
                    'error' => 'SESSION_IDLE_TIMEOUT',
                    'code' => 'SESSION_IDLE_TIMEOUT',
                    'message' => "Your session expired after {$idleLimitMinutes} minutes of inactivity. Please sign in again.",
                ], Response::HTTP_UNAUTHORIZED);
            }

            $request->session()->put('tenant_last_activity_at', now()->toIso8601String());
        }

        // 2. Real-time context_version validation (409 BRANCH_CONTEXT_CHANGED)
        if ($request->hasSession()) {
            $sessionContextVersion = $request->session()->get('auth_context_version');
            if ($sessionContextVersion !== null && (int) $sessionContextVersion !== (int) $user->context_version) {
                Log::warning('auth.branch_context_changed', [
                    'tenant_id' => $user->tenant_id,
                    'user_id' => $user->id,
                    'session_context_version' => (int) $sessionContextVersion,
                    'current_context_version' => (int) $user->context_version,
                ]);

                $payload = new StructuredBlockPayload(
                    ruleCode: RuleCode::BRANCH_CONTEXT_CHANGED,
                    responseCategory: RuleCode::BRANCH_CONTEXT_CHANGED->category(),
                    i18nKey: 'security.error.branch_context_changed',
                    userMessage: 'Your branch assignment or role permissions have changed. Please refresh your session.',
                    nextStepActor: 'NONE',
                    auditMetadata: [
                        'session_context_version' => (int) $sessionContextVersion,
                        'current_context_version' => (int) $user->context_version,
                    ],
                );

                return response()->json($payload->toArray(), Response::HTTP_CONFLICT);
            }
        }

        // 3. Evaluate Support Session (Impersonation) — strict max 60-minute READ ONLY enforcement
        $isSupportSession = false;
        $supportStaffName = null;

        if ($request->hasSession()) {
            $supportSession = $request->session()->get('support_session');
            if (is_array($supportSession) && isset($supportSession['expires_at'])) {
                $supportSessionId = isset($supportSession['session_id']) ? (string) $supportSession['session_id'] : null;
                $isRevokedInCache = $supportSessionId !== null && (bool) Cache::get("support_session:revoked:{$supportSessionId}", false);
                $isExpired = Carbon::parse((string) $supportSession['expires_at'])->isPast();

                if ($isRevokedInCache || $isExpired) {
                    Log::warning('auth.support_session_ended', [
                        'tenant_id' => $user->tenant_id,
                        'user_id' => $user->id,
                        'support_session_id' => $supportSessionId,
                        'reason' => $isRevokedInCache ? 'revoked' : 'ttl_expired',
                    ]);

                    $this->auditLogger->logTenantEvent(
                        tenantId: $user->tenant_id,
                        branchId: $user->branch_id,
                        actorId: $user->id,
                        eventType: 'SUPPORT_SESSION_ENDED',
                        targetType: 'platform_support_session',
                        targetId: $supportSessionId,
                        auditMetadata: [
                            'reason' => $isRevokedInCache ? 'revoked' : 'ttl_expired',
                            'staff_name' => $supportSession['staff_name'] ?? 'Japra Support',
                        ],
                        ipAddress: $request->ip(),
                    );

                    Auth::guard('web')->logout();
                    $request->session()->invalidate();
                    $request->session()->regenerateToken();

                    return response()->json([
                        'status' => 'error',
                        'error' => 'SUPPORT_SESSION_ENDED',
                        'code' => 'SUPPORT_SESSION_ENDED',
                        'message' => $isRevokedInCache
                            ? 'Support session was revoked and has been terminated.'
                            : 'Read-only support session TTL has expired and was automatically closed.',
                    ], Response::HTTP_UNAUTHORIZED);
                }

                $isSupportSession = true;
                $supportStaffName = isset($supportSession['staff_name']) ? (string) $supportSession['staff_name'] : 'Japra Support';
            }
        }

        $isBroadcastAuth = ltrim($request->path(), '/') === 'broadcasting/auth';
        $isReadMethod = in_array(strtoupper($request->method()), ['GET', 'HEAD'], true) || $isBroadcastAuth;
        $isLogoutRequest = ltrim($request->path(), '/') === 'api/auth/logout';

        if ($isSupportSession && ! $isReadMethod && ! $isLogoutRequest) {
            Log::warning('auth.support_session_write_blocked', [
                'tenant_id' => $user->tenant_id,
                'user_id' => $user->id,
                'method' => $request->method(),
                'path' => $request->path(),
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $user->tenant_id,
                branchId: $user->branch_id,
                actorId: $user->id,
                eventType: 'SOD_BLOCK',
                ruleCode: RuleCode::SUPPORT_SESSION_READ_ONLY->value,
                targetType: 'http_request',
                auditMetadata: [
                    'method' => $request->method(),
                    'path' => $request->path(),
                    'support_staff_name' => $supportStaffName,
                ],
                ipAddress: $request->ip(),
            );

            $payload = new StructuredBlockPayload(
                ruleCode: RuleCode::SUPPORT_SESSION_READ_ONLY,
                responseCategory: RuleCode::SUPPORT_SESSION_READ_ONLY->category(),
                i18nKey: 'security.error.support_session_read_only',
                userMessage: 'Support sessions are strictly read-only. Data mutations, approvals, and billing changes are blocked.',
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'support_staff_name' => $supportStaffName,
                ],
            );

            return response()->json($payload->toArray(), Response::HTTP_FORBIDDEN);
        }

        // 4. Light CQRS connection selection (pgsql_read vs pgsql_write + stickiness)
        $stickinessKey = $this->stickinessKey($user->tenant_id, $user->id);
        $isSticky = Cache::has($stickinessKey);
        $requiresPrimaryRead = $this->routeHasAttribute($request, RequiresPrimaryRead::class, 'requires_primary_read');
        $isStreamedRoute = $this->routeHasAttribute($request, StreamedRoute::class, 'is_streamed_route');

        $useReadReplica = $isStreamedRoute || $isSupportSession || ($isReadMethod && ! $requiresPrimaryRead && ! $isSticky);
        $connectionName = $useReadReplica ? 'pgsql_read' : 'pgsql_write';

        $this->tenantContext->set(
            tenantId: $user->tenant_id,
            branchId: $user->branch_id,
            userId: $user->id,
            isSupportSession: $isSupportSession,
            supportStaffName: $supportStaffName,
            connectionName: $connectionName,
        );

        Context::add('tenant_id', $user->tenant_id);
        if (class_exists(SentryIntegration::class)) {
            SentryIntegration::configureScope(static function (Scope $scope) use ($user): void {
                $scope->setTag('tenant_id', $user->tenant_id);
            });
        }

        DB::setDefaultConnection($connectionName);
        $connection = DB::connection($connectionName);

        $connection->beginTransaction();

        try {
            $connection->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$user->tenant_id]);

            if ($useReadReplica) {
                $connection->statement('SET LOCAL TRANSACTION READ ONLY');
            }

            /** @var Response $response */
            $response = $next($request);

            if ($response->getStatusCode() < 400) {
                if ($connection->transactionLevel() > 0) {
                    $connection->commit();
                }

                if (! $isReadMethod) {
                    Cache::put(
                        $stickinessKey,
                        true,
                        now()->addSeconds((int) config('japra.rw_stickiness_seconds', 5)),
                    );
                }
            } elseif ($connection->transactionLevel() > 0) {
                $connection->rollBack();
            }

            $response->headers->set('X-Japra-Connection', $connectionName);
            if ($isStreamedRoute) {
                $response->headers->set('X-Japra-Streamed', 'true');
            }

            return $response;
        } catch (Throwable $exception) {
            if ($connection->transactionLevel() > 0) {
                $connection->rollBack();
            }

            throw $exception;
        }
    }

    public function terminate(Request $request, Response $response): void
    {
        foreach (['pgsql_write', 'pgsql_read'] as $connName) {
            try {
                $conn = DB::connection($connName);
                while ($conn->transactionLevel() > 0) {
                    $conn->rollBack();
                }
            } catch (Throwable) {
                // Ignore disconnected pools during termination cleanup
            }
        }

        DB::setDefaultConnection('pgsql_write');
        $this->tenantContext->clear();

        // Clear cached Auth guards (SessionGuard / Sanctum RequestGuard) so Octane workers never leak user state across requests
        if (app()->bound('auth')) {
            app('auth')->forgetGuards();
        }
    }

    private function stickinessKey(string $tenantId, string $userId): string
    {
        return "rw_stickiness:{$tenantId}:{$userId}";
    }

    /**
     * @param  class-string  $attributeClass
     */
    private function routeHasAttribute(Request $request, string $attributeClass, string $defaultKey): bool
    {
        $route = $request->route();
        if (! $route instanceof Route) {
            return false;
        }

        $action = $route->getAction('uses');
        if (is_string($action) && str_contains($action, '@')) {
            [$controllerClass, $method] = explode('@', $action, 2);

            if (class_exists($controllerClass)) {
                $reflectionClass = new ReflectionClass($controllerClass);
                if ($reflectionClass->getAttributes($attributeClass) !== []) {
                    return true;
                }

                if ($reflectionClass->hasMethod($method)) {
                    $reflectionMethod = new ReflectionMethod($controllerClass, $method);
                    if ($reflectionMethod->getAttributes($attributeClass) !== []) {
                        return true;
                    }
                }
            }
        }

        return (bool) ($route->defaults[$defaultKey] ?? false);
    }
}
