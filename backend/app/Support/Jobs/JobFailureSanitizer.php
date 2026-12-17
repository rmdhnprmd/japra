<?php

declare(strict_types=1);

namespace App\Support\Jobs;

use Throwable;

/**
 * Sanitizes job exception messages and builds structured dead-letter log metadata
 * without leaking credentials, webhook tokens, SQL bindings, or PII.
 */
final class JobFailureSanitizer
{
    private const MAX_REASON_LENGTH = 500;

    public static function sanitize(?Throwable $exception, string $fallback = 'Background job exhausted retries.'): string
    {
        if (! $exception instanceof Throwable) {
            return $fallback;
        }

        $message = trim($exception->getMessage());
        if ($message === '') {
            return sprintf('%s: %s', class_basename($exception), $fallback);
        }

        // Redact Bearer tokens, URL query credentials, and email addresses
        $redacted = preg_replace(
            [
                '/Bearer\s+[A-Za-z0-9\-._~+\/]+=*/i',
                '/(token|secret|password|api_key|apikey|authorization|callback_token)=[^\s&]+/i',
                '/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i',
                '/\(Connection:\s*[^,]+,\s*SQL:\s*.*\)$/s',
            ],
            [
                'Bearer [REDACTED]',
                '$1=[REDACTED]',
                '[REDACTED_EMAIL]',
                '(SQL redacted)',
            ],
            $message,
        ) ?? $message;

        $normalized = preg_replace('/\s+/', ' ', trim($redacted)) ?? $fallback;

        return mb_substr($normalized, 0, self::MAX_REASON_LENGTH);
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    public static function safeContext(?Throwable $exception, array $extra = []): array
    {
        return array_merge($extra, [
            'exception_class' => $exception instanceof Throwable ? $exception::class : null,
            'exception_code' => $exception instanceof Throwable ? $exception->getCode() : null,
            'exception_message' => self::sanitize($exception),
        ]);
    }
}
