<?php

declare(strict_types=1);

namespace App\Support\Observability;

/**
 * UU PDP compliant recursive PII & credential scrubber shared by Sentry and JSON logging.
 * Masks NIK, NPWP, passwords, PINs, Authorization/DPoP/CSRF tokens, cookies, and payroll/salary payloads.
 */
final class PiiScrubber
{
    public const REDACTED = '[REDACTED]';

    private const MAX_DEPTH = 10;

    /**
     * Exact or substring key names (normalized lowercase snake_case) whose values must be redacted.
     *
     * @var list<string>
     */
    private const SENSITIVE_KEY_FRAGMENTS = [
        'nik',
        'npwp',
        'ktp',
        'no_ktp',
        'nomor_ktp',
        'no_npwp',
        'tax_id',
        'identity_number',
        'password',
        'passcode',
        'pin',
        'pos_pin',
        'online_pin',
        'otp',
        'totp',
        'mfa_secret',
        'recovery_code',
        'secret',
        'private_key',
        'api_key',
        'apikey',
        'authorization',
        'dpop',
        'csrf',
        'xsrf',
        'cookie',
        'set_cookie',
        'callback_token',
        'access_token',
        'refresh_token',
        'id_token',
        'bearer',
        'handoff_code',
        'ticket',
        'salary',
        'gaji',
        'take_home_pay',
        'net_pay',
        'gross_pay',
        'payroll',
        'allowance',
        'tunjangan',
        'bonus',
        'thr',
        'bpjs',
        'pph21',
        'bank_account',
        'account_number',
        'no_rekening',
        'rekening',
    ];

    /**
     * Keys that must never be redacted even if they contain partial substrings (e.g., request_id, tenant_id).
     *
     * @var list<string>
     */
    private const SAFE_KEYS = [
        'request_id',
        'tenant_id',
        'branch_id',
        'user_id',
        'actor_id',
        'device_id',
        'batch_id',
        'webhook_event_id',
        'event_id',
        'journal_id',
        'journal_number',
        'approval_item_id',
        'source_type',
        'source_id',
        'status',
        'http_status',
        'rule_code',
        'error_code',
        'environment',
        'provider',
        'receipt_count',
    ];

    /**
     * @param  array<array-key, mixed>  $payload
     * @return array<array-key, mixed>
     */
    public static function scrubArray(array $payload, int $depth = 0): array
    {
        if ($depth >= self::MAX_DEPTH) {
            return ['_truncated' => self::REDACTED];
        }

        $sanitized = [];
        foreach ($payload as $key => $value) {
            $keyString = (string) $key;
            if (self::isSensitiveKey($keyString)) {
                $sanitized[$key] = self::REDACTED;

                continue;
            }

            $sanitized[$key] = self::scrubValue($value, $depth + 1);
        }

        return $sanitized;
    }

    public static function scrubValue(mixed $value, int $depth = 0): mixed
    {
        if ($depth >= self::MAX_DEPTH) {
            return self::REDACTED;
        }

        if (is_array($value)) {
            return self::scrubArray($value, $depth);
        }

        if (is_string($value)) {
            return self::scrubString($value);
        }

        return $value;
    }

    public static function scrubString(string $input): string
    {
        if ($input === '') {
            return '';
        }

        $patterns = [
            // Authorization / DPoP headers
            '/\b(Bearer|DPoP)\s+[A-Za-z0-9\-._~+\/=]{8,}/i',
            // JWT tokens
            '/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/',
            // Cookie / Set-Cookie key=value pairs for session/csrf cookies
            '/\b(japra_(?:erp|admin|pos)_session|XSRF-TOKEN|laravel_session|session_id)=([^;\s]+)/i',
            // Key-value query params or log tokens
            '/\b(nik|npwp|ktp|no_ktp|password|password_hash|pin|pos_pin|online_pin|token|csrf_token|_token|x-csrf-token|x-xsrf-token|x-callback-token|dpop|x-dpop|secret|secret_key|api_key|apikey|authorization|callback_token|cookie|gaji|gaji_pokok|salary|base_salary|take_home_pay)\s*([=:])\s*([^\s&;,\]\}"\']+)/i',
            // JSON key-value fragments inside raw log strings/exception messages
            '/"(nik|npwp|ktp|no_ktp|password|password_hash|pin|pos_pin|online_pin|token|csrf_token|_token|dpop|secret|secret_key|api_key|authorization|callback_token|cookie|gaji|gaji_pokok|salary|base_salary|take_home_pay|payroll)"\s*:\s*"([^"]*)"/i',
            // Formatted Indonesian NPWP (e.g. 01.234.567.8-901.000)
            '/\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/',
        ];

        $replacements = [
            '$1 '.self::REDACTED,
            '[REDACTED_JWT]',
            '$1='.self::REDACTED,
            '$1$2'.self::REDACTED,
            '"$1":"'.self::REDACTED.'"',
            '[REDACTED_NPWP]',
        ];

        return preg_replace($patterns, $replacements, $input) ?? $input;
    }

    public static function isSensitiveKey(string $key): bool
    {
        $normalized = strtolower(trim(str_replace(['-', ' '], '_', $key)));
        if ($normalized === '' || in_array($normalized, self::SAFE_KEYS, true)) {
            return false;
        }

        // Exact or suffix `_token` / `_secret` / `_password` / `_pin` / `_key`
        if (str_ends_with($normalized, '_token')
            || str_ends_with($normalized, '_secret')
            || str_ends_with($normalized, '_password')
            || str_ends_with($normalized, '_pin')
            || str_ends_with($normalized, '_salary')
            || str_ends_with($normalized, '_gaji')) {
            return true;
        }

        foreach (self::SENSITIVE_KEY_FRAGMENTS as $fragment) {
            if ($normalized === $fragment || str_contains($normalized, $fragment)) {
                // Avoid false positives for non-sensitive words like "token_count" or "pin_verified" boolean flags if needed,
                // Wait: safer to redact unless explicitly safe-listed above.
                return true;
            }
        }

        return false;
    }
}
