<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Services\TenantContext;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Standard Sprint 1 Octane State-Leak Test Harness (Tech 07).
 * Dispatches sequential HTTP requests through the SAME Laravel HTTP Kernel instance
 * (handle + terminate without rebooting the application container) to simulate a
 * persistent FrankenPHP / Laravel Octane worker and prove zero state leakage.
 */
final class OctaneStateLeakHarness
{
    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, string>  $headers
     * @param  array<string, string>  $cookies
     */
    public static function dispatchOnSameWorker(
        Kernel $kernel,
        string $method,
        string $uri,
        string $host = 'app.japra.com',
        array $payload = [],
        array $headers = [],
        array $cookies = [],
    ): Response {
        $server = [
            'HTTP_HOST' => $host,
            'SERVER_NAME' => $host,
            'HTTP_ACCEPT' => 'application/json',
            'CONTENT_TYPE' => 'application/json',
        ];

        foreach ($headers as $name => $value) {
            $normalized = 'HTTP_'.strtoupper(str_replace('-', '_', $name));
            $server[$normalized] = $value;
        }

        $content = in_array(strtoupper($method), ['GET', 'HEAD'], true) || $payload === []
            ? null
            : json_encode($payload, JSON_THROW_ON_ERROR);

        $request = Request::create(
            uri: "https://{$host}{$uri}",
            method: strtoupper($method),
            parameters: [],
            cookies: $cookies,
            files: [],
            server: $server,
            content: $content,
        );

        $response = $kernel->handle($request);
        $kernel->terminate($request, $response);

        return $response;
    }

    /**
     * Asserts that no tenant context, DB connection override, dangling transaction,
     * or admin cookie configuration leaked onto the persistent Octane worker.
     */
    public static function assertCleanWorkerState(): void
    {
        $context = app(TenantContext::class);

        expect($context->tenantId())->toBeNull()
            ->and($context->branchId())->toBeNull()
            ->and($context->userId())->toBeNull()
            ->and($context->isSupportSession())->toBeFalse()
            ->and(DB::getDefaultConnection())->toBe('pgsql_write')
            ->and(DB::connection('pgsql_write')->transactionLevel())->toBe(0)
            ->and(DB::connection('pgsql_read')->transactionLevel())->toBe(0)
            ->and(config('session.cookie'))->toBe(config('japra.cookies.erp'));
    }
}

