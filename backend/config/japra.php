<?php

declare(strict_types=1);

$parseHosts = static fn (string $raw): array => array_values(array_filter(array_map(
    static fn (string $host): string => strtolower(trim($host)),
    explode(',', $raw),
)));

return [
    'hosts' => [
        'erp' => $parseHosts((string) env('JAPRA_ERP_HOSTS', 'app.japra.com,app.japra.local,localhost,127.0.0.1')),
        'admin' => $parseHosts((string) env('JAPRA_ADMIN_HOSTS', 'admin.japra.com,admin.japra.local')),
        'pos' => $parseHosts((string) env('JAPRA_POS_HOSTS', 'pos.japra.com,pos.japra.local')),
        'public' => $parseHosts((string) env('JAPRA_PUBLIC_HOSTS', 'japra.com,www.japra.com')),
    ],

    'cookies' => [
        'erp' => env('JAPRA_ERP_SESSION_COOKIE', 'japra_erp_session'),
        'admin' => env('JAPRA_ADMIN_SESSION_COOKIE', 'japra_admin_session'),
        'pos' => env('JAPRA_POS_SESSION_COOKIE', 'japra_pos_session'),
    ],

    'idle_timeout_minutes' => [
        'platform' => (int) env('JAPRA_PLATFORM_IDLE_MINUTES', 15),
        'tenant_admin' => (int) env('JAPRA_TA_IDLE_MINUTES', 15),
        'staff' => (int) env('JAPRA_STAFF_IDLE_MINUTES', 120),
    ],

    'rw_stickiness_seconds' => (int) env('JAPRA_RW_STICKINESS_SECONDS', 5),

    'handoff_ttl_seconds' => (int) env('JAPRA_HANDOFF_TTL_SECONDS', 60),

    'pos_app_url' => env('JAPRA_POS_APP_URL', 'https://pos.japra.com'),
    'erp_app_url' => env('JAPRA_ERP_APP_URL', 'https://app.japra.com'),
];

