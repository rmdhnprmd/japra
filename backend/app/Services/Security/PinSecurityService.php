<?php

declare(strict_types=1);

namespace App\Services\Security;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

/**
 * Shared PIN validation, weak-PIN rejection, and 5-attempt lockout checks (PRD 12, PRD 14, PRD 16).
 */
final class PinSecurityService
{
    public const PBKDF2_ITERATIONS = 600000;

    /** @var list<string> */
    private const BLOCKED_WEAK_PINS = [
        '000000',
        '111111',
        '222222',
        '333333',
        '444444',
        '555555',
        '666666',
        '777777',
        '888888',
        '999999',
        '123456',
        '654321',
        '012345',
        '543210',
        '112233',
        '121212',
    ];

    public function isWeakPin(string $pin): bool
    {
        if (in_array($pin, self::BLOCKED_WEAK_PINS, true)) {
            return true;
        }

        // Reject single-digit repeated PINs of any length (e.g. 00000000)
        if (preg_match('/^(\d)\1+$/', $pin) === 1) {
            return true;
        }

        return false;
    }

    /**
     * Verifies a Tenant Admin's 6-8 digit Online PIN with 5-attempt automatic lockout (PRD 16 §2.1).
     *
     * @return array{ok: bool, code?: string, message?: string, remaining_attempts?: int}
     */
    public function verifyOnlinePin(User $user, string $pin): array
    {
        if (empty($user->online_pin_hash)) {
            return [
                'ok' => false,
                'code' => 'ONLINE_PIN_NOT_CONFIGURED',
                'message' => 'Tenant Admin Online PIN has not been configured yet. Set it in Profile > Security first.',
            ];
        }

        if ($user->online_pin_locked_until !== null && $user->online_pin_locked_until->isFuture()) {
            return [
                'ok' => false,
                'code' => 'ONLINE_PIN_LOCKED',
                'message' => 'Online PIN is locked after 5 failed attempts. Reset your PIN in Profile > Security.',
            ];
        }

        if (! Hash::check($pin, (string) $user->online_pin_hash)) {
            $attempts = (int) $user->online_pin_failed_attempts + 1;
            $updates = ['online_pin_failed_attempts' => $attempts];
            if ($attempts >= 5) {
                $updates['online_pin_locked_until'] = now()->addHours(24);
            }

            $user->forceFill($updates)->save();

            return [
                'ok' => false,
                'code' => $attempts >= 5 ? 'ONLINE_PIN_LOCKED' : 'INVALID_ONLINE_PIN',
                'message' => $attempts >= 5
                    ? 'Online PIN locked after 5 consecutive failed attempts. Reset your PIN in Profile > Security.'
                    : 'Incorrect Online PIN.',
                'remaining_attempts' => max(0, 5 - $attempts),
            ];
        }

        if ((int) $user->online_pin_failed_attempts > 0 || $user->online_pin_locked_until !== null) {
            $user->forceFill([
                'online_pin_failed_attempts' => 0,
                'online_pin_locked_until' => null,
            ])->save();
        }

        return ['ok' => true];
    }

    /**
     * Generates synchronized bcrypt + PBKDF2-HMAC-SHA256 (>= 600,000 iterations) verifier attributes
     * for online and offline Web Crypto POS PIN verification (PRD 04 & Tech 06 §3.1).
     *
     * @return array{
     *     pos_pin_hash: string,
     *     pos_pin_pbkdf2_hash: string,
     *     pos_pin_pbkdf2_salt: string,
     *     pos_pin_pbkdf2_iterations: int,
     *     pos_pin_rotated_at: Carbon
     * }
     */
    public function makePosPinAttributes(string $pin): array
    {
        $salt = bin2hex(random_bytes(16));
        $iterations = self::PBKDF2_ITERATIONS;
        $pbkdf2 = hash_pbkdf2('sha256', $pin, $salt, $iterations, 64, false);

        return [
            'pos_pin_hash' => Hash::make($pin),
            'pos_pin_pbkdf2_hash' => $pbkdf2,
            'pos_pin_pbkdf2_salt' => $salt,
            'pos_pin_pbkdf2_iterations' => $iterations,
            'pos_pin_rotated_at' => now(),
        ];
    }

    public function verifyPosPin(User $user, string $pin): bool
    {
        if (empty($user->pos_pin_hash)) {
            return false;
        }

        return Hash::check($pin, (string) $user->pos_pin_hash);
    }
}
