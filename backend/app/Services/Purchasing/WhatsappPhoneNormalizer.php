<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

final class WhatsappPhoneNormalizer
{
    /**
     * Normalizes Indonesian phone inputs (08..., +62..., 62...) into numeric WhatsApp E.164 digits without '+'.
     */
    public static function normalize(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        $digits = preg_replace('/\D+/', '', trim($raw)) ?? '';
        if ($digits === '' || strlen($digits) < 8 || strlen($digits) > 16) {
            return null;
        }

        if (str_starts_with($digits, '62')) {
            return strlen($digits) >= 10 && strlen($digits) <= 16 ? $digits : null;
        }

        if (str_starts_with($digits, '0')) {
            $normalized = '62'.substr($digits, 1);

            return strlen($normalized) >= 10 && strlen($normalized) <= 16 ? $normalized : null;
        }

        $normalized = '62'.$digits;

        return strlen($normalized) >= 10 && strlen($normalized) <= 16 ? $normalized : null;
    }
}
