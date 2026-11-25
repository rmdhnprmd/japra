<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * Layer 2 Idempotency Middleware (Tech 05 §2):
 * - Lock TTL 120s (409 on concurrent in-flight duplicate)
 * - Response replay cache TTL 24h (86400s)
 */
final class EnforceIdempotency
{
    private const LOCK_TTL_SECONDS = 120;

    private const CACHE_TTL_SECONDS = 86400;

    public function __construct(
        private readonly TenantContext $tenantContext,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), ['POST', 'PUT', 'PATCH'], true)) {
            return $next($request);
        }

        $key = trim((string) $request->header('Idempotency-Key', ''));
        if ($key === '') {
            return $next($request);
        }

        if (strlen($key) > 120) {
            return response()->json([
                'error' => 'INVALID_IDEMPOTENCY_KEY',
                'message' => 'Idempotency-Key header must not exceed 120 characters.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $tenantScope = $this->tenantContext->tenantId() ?? 'global';
        $fingerprint = hash('sha256', implode('|', [
            $tenantScope,
            $request->method(),
            $request->path(),
            $key,
        ]));

        $cacheKey = "idem:res:{$fingerprint}";
        $cached = Cache::get($cacheKey);
        if (is_array($cached) && isset($cached['status'], $cached['body'])) {
            return response($cached['body'], (int) $cached['status'], [
                'Content-Type' => (string) ($cached['content_type'] ?? 'application/json'),
                'X-Idempotency-Replay' => 'true',
            ]);
        }

        $lock = Cache::lock("idem:lock:{$fingerprint}", self::LOCK_TTL_SECONDS);
        if (! $lock->get()) {
            return response()->json([
                'error' => 'IDEMPOTENCY_IN_FLIGHT',
                'message' => 'A request with this Idempotency-Key is currently being processed. Please retry shortly.',
            ], Response::HTTP_CONFLICT);
        }

        try {
            $cachedAgain = Cache::get($cacheKey);
            if (is_array($cachedAgain) && isset($cachedAgain['status'], $cachedAgain['body'])) {
                return response($cachedAgain['body'], (int) $cachedAgain['status'], [
                    'Content-Type' => (string) ($cachedAgain['content_type'] ?? 'application/json'),
                    'X-Idempotency-Replay' => 'true',
                ]);
            }

            /** @var Response $response */
            $response = $next($request);

            if ($response->getStatusCode() >= 200 && $response->getStatusCode() < 500) {
                Cache::put($cacheKey, [
                    'status' => $response->getStatusCode(),
                    'body' => (string) $response->getContent(),
                    'content_type' => $response->headers->get('Content-Type', 'application/json'),
                ], self::CACHE_TTL_SECONDS);
            }

            return $response;
        } finally {
            $lock->release();
        }
    }
}
