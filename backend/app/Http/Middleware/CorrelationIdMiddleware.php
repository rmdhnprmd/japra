<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Sentry\Laravel\Integration as SentryIntegration;
use Sentry\State\Scope;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Assigns or propagates a sanitized `X-Request-Id` correlation ID across HTTP responses,
 * Laravel Context (including queued jobs), structured JSON logs, and Sentry tags.
 */
final class CorrelationIdMiddleware
{
    public const HEADER_NAME = 'X-Request-Id';

    public function handle(Request $request, Closure $next): Response
    {
        $requestId = $this->resolveRequestId($request);

        // Always reset tenant_id at request entry to prevent stale worker context across Octane requests
        Context::forget('tenant_id');
        Context::add([
            'request_id' => $requestId,
        ]);

        $request->attributes->set('request_id', $requestId);
        $request->headers->set(self::HEADER_NAME, $requestId);

        if (class_exists(SentryIntegration::class)) {
            SentryIntegration::configureScope(static function (Scope $scope) use ($requestId): void {
                $scope->setTag('request_id', $requestId);
            });
        }

        /** @var Response $response */
        $response = $next($request);
        $response->headers->set(self::HEADER_NAME, $requestId);

        return $response;
    }

    private function resolveRequestId(Request $request): string
    {
        $incoming = trim((string) $request->header(self::HEADER_NAME, ''));
        if ($incoming !== '' && strlen($incoming) <= 64 && preg_match('/^[A-Za-z0-9._:-]+$/', $incoming) === 1) {
            return $incoming;
        }

        return Uuid::v7()->toRfc4122();
    }
}
