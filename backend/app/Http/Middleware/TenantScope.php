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
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use ReflectionClass;
use ReflectionMethod;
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

        // 2. Real-time context_version validation (409 BRANCH_CONTEXT_CHANGED)
        if ($request->hasSession()) {
            $sessionContextVersion = $request->session()->get('auth_context_version');
            if ($sessionContextVersion !== null && (int) $sessionContextVersion !== (int) $user->context_version) {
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

        // 3. Evaluate Support Session (Impersonation) — strict 60-minute READ ONLY enforcement
        $isSupportSession = false;
        $supportStaffName = null;

        if ($request->hasSession()) {
            $supportSession = $request->session()->get('support_session');
            if (is_array($supportSession) && isset($supportSession['expires_at'])) {
                if (Carbon::parse((string) $supportSession['expires_at'])->isFuture()) {
                    $isSupportSession = true;
                    $supportStaffName = isset($supportSession['staff_name']) ? (string) $supportSession['staff_name'] : 'Japra Support';
                } else {
                    $request->session()->forget('support_session');
                }
            }
        }

        $isReadMethod = in_array(strtoupper($request->method()), ['GET', 'HEAD'], true);

        if ($isSupportSession && ! $isReadMethod) {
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
        $requiresPrimaryRead = $this->routeRequiresPrimaryRead($request);
        $isStreamedRoute = $this->routeIsStreamed($request);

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

    private function routeRequiresPrimaryRead(Request $request): bool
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
                if ($reflectionClass->getAttributes(RequiresPrimaryRead::class) !== []) {
                    return true;
                }

                if ($reflectionClass->hasMethod($method)) {
                    $reflectionMethod = new ReflectionMethod($controllerClass, $method);
                    if ($reflectionMethod->getAttributes(RequiresPrimaryRead::class) !== []) {
                        return true;
                    }
                }
            }
        }

        return (bool) ($route->defaults['requires_primary_read'] ?? false);
    }

    private function routeIsStreamed(Request $request): bool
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
                if ($reflectionClass->getAttributes(StreamedRoute::class) !== []) {
                    return true;
                }

                if ($reflectionClass->hasMethod($method)) {
                    $reflectionMethod = new ReflectionMethod($controllerClass, $method);
                    if ($reflectionMethod->getAttributes(StreamedRoute::class) !== []) {
                        return true;
                    }
                }
            }
        }

        return (bool) ($route->defaults['is_streamed_route'] ?? false);
    }
}
