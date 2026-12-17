<?php

declare(strict_types=1);

namespace App\Services\Config;

use RuntimeException;

/**
 * Fail-fast production secrets and runtime safety guard (L2-OPS-02).
 * Prevents production boot when required payment/webhook secrets are missing or left on dev placeholders.
 */
final class ProductionConfigGuard
{
    /** @var list<string> */
    private const FORBIDDEN_DEV_PLACEHOLDERS = [
        'japra_xendit_dev_callback_token',
        'japra_shopee_dev_secret',
        'japra_tokopedia_dev_secret',
        'japra_tiktok_shop_dev_secret',
        'CHANGE_ME',
    ];

    public static function assertCurrentConfig(): void
    {
        /** @var array<string, mixed> $servicesConfig */
        $servicesConfig = (array) config('services', []);

        self::assertProductionSecretsConfigured($servicesConfig);

        /** @var list<string> $allowedOrigins */
        $allowedOrigins = array_values(array_map('strval', (array) config('cors.allowed_origins', [])));
        self::assertProductionCorsOrigins($allowedOrigins);
    }

    /**
     * @param  list<string>  $allowedOrigins
     */
    public static function assertProductionCorsOrigins(array $allowedOrigins): void
    {
        $cleanOrigins = array_values(array_filter(array_map(
            static fn (string $origin): string => strtolower(trim($origin)),
            $allowedOrigins,
        )));

        if ($cleanOrigins === []) {
            throw new RuntimeException('Production CORS allowlist (CORS_ALLOWED_ORIGINS) must not be empty.');
        }

        foreach ($cleanOrigins as $origin) {
            if (
                $origin === '*'
                || str_contains($origin, 'localhost')
                || str_contains($origin, '127.0.0.1')
                || str_contains($origin, '.local')
            ) {
                throw new RuntimeException(
                    "Insecure CORS origin '{$origin}' is forbidden in production."
                );
            }
        }
    }

    /**
     * @param  array<string, mixed>  $servicesConfig
     */
    public static function assertProductionSecretsConfigured(array $servicesConfig): void
    {
        $xendit = is_array($servicesConfig['xendit'] ?? null) ? $servicesConfig['xendit'] : [];
        $channels = is_array($servicesConfig['channels'] ?? null) ? $servicesConfig['channels'] : [];

        $required = [
            'XENDIT_SECRET_KEY' => $xendit['secret_key'] ?? null,
            'XENDIT_CALLBACK_TOKEN' => $xendit['callback_token'] ?? null,
            'SHOPEE_WEBHOOK_SECRET' => is_array($channels['shopee'] ?? null) ? ($channels['shopee']['webhook_secret'] ?? null) : null,
            'TOKOPEDIA_WEBHOOK_SECRET' => is_array($channels['tokopedia'] ?? null) ? ($channels['tokopedia']['webhook_secret'] ?? null) : null,
            'TIKTOK_SHOP_WEBHOOK_SECRET' => is_array($channels['tiktok_shop'] ?? null) ? ($channels['tiktok_shop']['webhook_secret'] ?? null) : null,
        ];

        $violations = [];
        foreach ($required as $envName => $rawValue) {
            $value = trim((string) ($rawValue ?? ''));
            if ($value === '' || in_array($value, self::FORBIDDEN_DEV_PLACEHOLDERS, true)) {
                $violations[] = $envName;
            }
        }

        if ($violations !== []) {
            throw new RuntimeException(
                'Missing or insecure production configuration secrets: '.implode(', ', $violations).'.'
            );
        }
    }
}
