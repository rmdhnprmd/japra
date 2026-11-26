<?php

declare(strict_types=1);

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_values(array_filter(array_map(
        static fn (string $origin): string => trim($origin),
        explode(',', (string) env(
            'CORS_ALLOWED_ORIGINS',
            'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001,http://app.japra.local:3000,http://admin.japra.local:3000,http://pos.japra.local:3001,https://app.japra.com,https://admin.japra.com,https://pos.japra.com,https://japra.com'
        )),
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => ['X-Japra-Connection', 'X-Japra-Session-Cookie'],

    'max_age' => 0,

    'supports_credentials' => true,
];

