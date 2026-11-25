<?php

declare(strict_types=1);

namespace App\Services\Auth;

/**
 * Pure-PHP RFC 6238 TOTP & 10-code Backup Recovery manager (PRD 12 §2.2 & §3.1).
 */
final class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function generateSecret(int $length = 32): string
    {
        $secret = '';
        $maxIndex = strlen(self::BASE32_ALPHABET) - 1;

        for ($i = 0; $i < $length; $i++) {
            $secret .= self::BASE32_ALPHABET[random_int(0, $maxIndex)];
        }

        return $secret;
    }

    public function buildOtpAuthUri(string $base32Secret, string $accountLabel, string $issuer = 'JapraERP'): string
    {
        $encodedIssuer = rawurlencode($issuer);
        $encodedLabel = rawurlencode("{$issuer}:{$accountLabel}");

        return "otpauth://totp/{$encodedLabel}?secret={$base32Secret}&issuer={$encodedIssuer}&algorithm=SHA1&digits=6&period=30";
    }

    public function generateCode(string $base32Secret, ?int $timestamp = null, int $period = 30, int $digits = 6): string
    {
        $timeSlice = intdiv($timestamp ?? time(), $period);
        $secretKey = $this->base32Decode($base32Secret);

        $timeBinary = pack('N*', 0).pack('N*', $timeSlice);
        $hash = hash_hmac('sha1', $timeBinary, $secretKey, true);
        $offset = ord($hash[19]) & 0x0F;

        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF)
        );

        $modulo = 10 ** $digits;

        return str_pad((string) ($truncated % $modulo), $digits, '0', STR_PAD_LEFT);
    }

    public function verifyCode(string $base32Secret, string $code, int $window = 1): bool
    {
        $clean = preg_replace('/\D+/', '', $code) ?? '';
        if (strlen($clean) !== 6) {
            return false;
        }

        $now = time();
        for ($offset = -$window; $offset <= $window; $offset++) {
            $expected = $this->generateCode($base32Secret, $now + ($offset * 30));
            if (hash_equals($expected, $clean)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Generates 10 human-readable single-use recovery codes (PRD 12 §2.2).
     *
     * @return list<string>
     */
    public function generateRecoveryCodes(int $count = 10): array
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max = strlen($alphabet) - 1;
        $codes = [];

        for ($i = 0; $i < $count; $i++) {
            $p1 = '';
            $p2 = '';
            for ($j = 0; $j < 4; $j++) {
                $p1 .= $alphabet[random_int(0, $max)];
                $p2 .= $alphabet[random_int(0, $max)];
            }
            $codes[] = "JPR-{$p1}-{$p2}";
        }

        return $codes;
    }

    /**
     * @param  list<string>  $plainCodes
     * @return list<string>
     */
    public function hashRecoveryCodes(array $plainCodes): array
    {
        return array_values(array_map(
            static fn (string $code): string => hash('sha256', strtoupper(trim($code))),
            $plainCodes,
        ));
    }

    /**
     * Verifies a backup recovery code and returns the remaining hashed codes if matched, or null.
     *
     * @param  list<string>  $hashedCodes
     * @return list<string>|null
     */
    public function consumeRecoveryCode(array $hashedCodes, string $inputCode): ?array
    {
        $needle = hash('sha256', strtoupper(trim($inputCode)));

        foreach ($hashedCodes as $index => $storedHash) {
            if (hash_equals($storedHash, $needle)) {
                unset($hashedCodes[$index]);

                return array_values($hashedCodes);
            }
        }

        return null;
    }

    private function base32Decode(string $secret): string
    {
        $secret = strtoupper(preg_replace('/[^A-Z2-7]/i', '', $secret) ?? '');
        $buffer = 0;
        $bitsLeft = 0;
        $output = '';

        for ($i = 0, $len = strlen($secret); $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $secret[$i]);
            if ($pos === false) {
                continue;
            }

            $buffer = ($buffer << 5) | $pos;
            $bitsLeft += 5;

            if ($bitsLeft >= 8) {
                $bitsLeft -= 8;
                $output .= chr(($buffer >> $bitsLeft) & 0xFF);
            }
        }

        return $output;
    }
}

