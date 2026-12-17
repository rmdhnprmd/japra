<?php

declare(strict_types=1);

$appEnv = (string) env('APP_ENV', 'production');
$defaultAllowedOrigins = $appEnv === 'production'
    ? 'https://app.japra.com,https://admin.japra.com,https://pos.japra.com,https://japra.com'
    : 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001,http://app.japra.local:3000,http://admin.japra.local:3000,http://pos.japra.local:3001,https://app.japra.com,https://admin.japra.com,https://pos.japra.com,https://japra.com';

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'broadcasting/auth'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_filter(array_map(
        static fn (string $origin): string => trim($origin),
        explode(',', (string) env('CORS_ALLOWED_ORIGINS', $defaultAllowedOrigins)),
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Idempotency-Key',
        'Origin',
        'X-Requested-With',
        'X-CSRF-TOKEN',
        'X-XSRF-TOKEN',
        'X-POS-Device-Id',
        'X-POS-DPoP',
        'CF-Turnstile-Response',
    ],

    'exposed_headers' => [
        'X-Japra-Connection',
        'X-Japra-Session-Cookie',
        'X-Japra-Streamed',
        'Content-Disposition',
        'Retry-After',
        'X-RateLimit-Limit',
        'X-RateLimit-Remaining',
    ],

    'max_age' => (int) env('CORS_MAX_AGE', 3600),

    'supports_credentials' => true,
];
