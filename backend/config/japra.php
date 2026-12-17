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
    'password_reset_ttl_minutes' => (int) env('JAPRA_PASSWORD_RESET_TTL_MINUTES', 30),

    'pos_app_url' => env('JAPRA_POS_APP_URL', 'https://pos.japra.com'),
    'erp_app_url' => env('JAPRA_ERP_APP_URL', 'https://app.japra.com'),

    'rate_limits' => [
        'api_read_per_minute' => (int) env('RATE_LIMIT_API_READ_PER_MINUTE', 300),
        'api_write_per_minute' => (int) env('RATE_LIMIT_API_WRITE_PER_MINUTE', 120),
        'tenant_read_per_minute' => (int) env('RATE_LIMIT_TENANT_READ_PER_MINUTE', 1200),
        'tenant_write_per_minute' => (int) env('RATE_LIMIT_TENANT_WRITE_PER_MINUTE', 600),
        'auth_strict_per_minute' => (int) env('RATE_LIMIT_AUTH_STRICT_PER_MINUTE', 30),
        'auth_signup_per_hour' => (int) env('RATE_LIMIT_AUTH_SIGNUP_PER_HOUR', 5),
        'auth_password_reset_per_15m' => (int) env('RATE_LIMIT_AUTH_PASSWORD_RESET_PER_15M', 5),
        'auth_mfa_per_15m' => (int) env('RATE_LIMIT_AUTH_MFA_PER_15M', 10),
        'auth_handoff_per_minute' => (int) env('RATE_LIMIT_AUTH_HANDOFF_PER_MINUTE', 15),
        'public_demo_per_hour' => (int) env('RATE_LIMIT_PUBLIC_DEMO_PER_HOUR', 5),
        'xendit_webhook_per_minute' => (int) env('XENDIT_WEBHOOK_RATE_LIMIT_PER_MINUTE', 120),
    ],

    'enforce_csrf_in_tests' => false,
    'enforce_turnstile_in_tests' => false,
    'allow_test_permission_fallback' => true,
];
