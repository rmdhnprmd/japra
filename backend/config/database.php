<?php

use Illuminate\Support\Str;
use Pdo\Mysql;

$pgsqlBase = static fn (string $usernameEnv, string $passwordEnv, string $defaultUser, ?string $hostEnv = null): array => [
    'driver' => 'pgsql',
    'url' => env('DB_URL'),
    'host' => env($hostEnv ?? 'DB_HOST', env('DB_HOST', '127.0.0.1')),
    'port' => env('DB_PORT', '5432'),
    'database' => env('DB_DATABASE', 'japra_erp'),
    'username' => env($usernameEnv, $defaultUser),
    'password' => env($passwordEnv, env('DB_PASSWORD', '')),
    'charset' => env('DB_CHARSET', 'utf8'),
    'prefix' => '',
    'prefix_indexes' => true,
    'search_path' => 'public',
    'sslmode' => env('DB_SSLMODE', 'prefer'),
    'timezone' => 'UTC',
];

return [

    'default' => env('DB_CONNECTION', 'pgsql_write'),

    'connections' => [

        'sqlite' => [
            'driver' => 'sqlite',
            'url' => env('DB_URL'),
            'database' => env('DB_DATABASE', database_path('database.sqlite')),
            'prefix' => '',
            'foreign_key_constraints' => env('DB_FOREIGN_KEYS', true),
            'busy_timeout' => null,
            'journal_mode' => null,
            'synchronous' => null,
            'transaction_mode' => 'DEFERRED',
        ],

        'mysql' => [
            'driver' => 'mysql',
            'url' => env('DB_URL'),
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', '3306'),
            'database' => env('DB_DATABASE', 'laravel'),
            'username' => env('DB_USERNAME', 'root'),
            'password' => env('DB_PASSWORD', ''),
            'unix_socket' => env('DB_SOCKET', ''),
            'charset' => env('DB_CHARSET', 'utf8mb4'),
            'collation' => env('DB_COLLATION', 'utf8mb4_unicode_ci'),
            'prefix' => '',
            'prefix_indexes' => true,
            'strict' => true,
            'engine' => null,
            'options' => extension_loaded('pdo_mysql') ? array_filter([
                Mysql::ATTR_SSL_CA => env('MYSQL_ATTR_SSL_CA'),
            ]) : [],
        ],

        // Generic PostgreSQL connection (defaults to migrator for CLI/artisan migrate)
        'pgsql' => $pgsqlBase('DB_USERNAME', 'DB_PASSWORD', 'app_migrator'),

        // 1. Operational Primary Write (app_runtime, NOBYPASSRLS, FORCE RLS enforced)
        'pgsql_write' => $pgsqlBase('DB_RUNTIME_USERNAME', 'DB_RUNTIME_PASSWORD', 'app_runtime'),

        // 2. Operational Read Replica (app_runtime, SET LOCAL TRANSACTION READ ONLY)
        'pgsql_read' => $pgsqlBase('DB_RUNTIME_USERNAME', 'DB_RUNTIME_PASSWORD', 'app_runtime', 'DB_READ_HOST'),

        // 3. DDL & Migrations Owner (app_migrator, NOBYPASSRLS)
        'pgsql_migrator' => $pgsqlBase('DB_MIGRATOR_USERNAME', 'DB_MIGRATOR_PASSWORD', 'app_migrator'),

        // 4. Independent Immutable Audit Writer (app_audit_writer, INSERT-only on activity_logs)
        'pgsql_audit' => $pgsqlBase('DB_AUDIT_USERNAME', 'DB_AUDIT_PASSWORD', 'app_audit_writer'),

        // 5. UU PDP Redaction, Trial Sample Purge, & Tiered Hard Purge Worker (app_compliance_worker)
        'pgsql_compliance' => $pgsqlBase('DB_COMPLIANCE_USERNAME', 'DB_COMPLIANCE_PASSWORD', 'app_compliance_worker'),

        // 6. Narrow Pre-Login Lookup for Tab 1 & Tab 2 (app_auth_lookup)
        'pgsql_auth_lookup' => $pgsqlBase('DB_AUTH_LOOKUP_USERNAME', 'DB_AUTH_LOOKUP_PASSWORD', 'app_auth_lookup'),

        // 7. Internal Platform Auth (app_platform_auth, admin.japra.com)
        'pgsql_platform_auth' => $pgsqlBase('DB_PLATFORM_AUTH_USERNAME', 'DB_PLATFORM_AUTH_PASSWORD', 'app_platform_auth'),

        // 8. Isolated Public CMS Editor (app_platform_cms, zero access to tenant tables)
        'pgsql_platform_cms' => $pgsqlBase('DB_PLATFORM_CMS_USERNAME', 'DB_PLATFORM_CMS_PASSWORD', 'app_platform_cms'),

        // 9. Global Platform Operations (app_super_admin, BYPASSRLS)
        'pgsql_super_admin' => $pgsqlBase('DB_SUPER_ADMIN_USERNAME', 'DB_SUPER_ADMIN_PASSWORD', 'app_super_admin'),

    ],

    'migrations' => [
        'table' => 'migrations',
        'update_date_on_publish' => true,
    ],

    'redis' => [

        'client' => env('REDIS_CLIENT', 'phpredis'),

        'options' => [
            'cluster' => env('REDIS_CLUSTER', 'redis'),
            'prefix' => env('REDIS_PREFIX', Str::slug((string) env('APP_NAME', 'japraerp')).'-database-'),
            'persistent' => env('REDIS_PERSISTENT', false),
        ],

        'default' => [
            'url' => env('REDIS_URL'),
            'host' => env('REDIS_HOST', '127.0.0.1'),
            'username' => env('REDIS_USERNAME'),
            'password' => env('REDIS_PASSWORD'),
            'port' => env('REDIS_PORT', '6379'),
            'database' => env('REDIS_DB', '0'),
            'max_retries' => env('REDIS_MAX_RETRIES', 3),
            'backoff_algorithm' => env('REDIS_BACKOFF_ALGORITHM', 'decorrelated_jitter'),
            'backoff_base' => env('REDIS_BACKOFF_BASE', 100),
            'backoff_cap' => env('REDIS_BACKOFF_CAP', 1000),
        ],

        'cache' => [
            'url' => env('REDIS_URL'),
            'host' => env('REDIS_HOST', '127.0.0.1'),
            'username' => env('REDIS_USERNAME'),
            'password' => env('REDIS_PASSWORD'),
            'port' => env('REDIS_PORT', '6379'),
            'database' => env('REDIS_CACHE_DB', '1'),
            'max_retries' => env('REDIS_MAX_RETRIES', 3),
            'backoff_algorithm' => env('REDIS_BACKOFF_ALGORITHM', 'decorrelated_jitter'),
            'backoff_base' => env('REDIS_BACKOFF_BASE', 100),
            'backoff_cap' => env('REDIS_BACKOFF_CAP', 1000),
        ],

    ],

];
