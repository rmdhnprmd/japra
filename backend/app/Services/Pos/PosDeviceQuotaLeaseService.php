<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosDevice;
use Illuminate\Support\Carbon;

/**
 * Issues and verifies server-signed 8-shift / 72-hour offline quota leases for POS devices.
 */
final class PosDeviceQuotaLeaseService
{
    /**
     * Generates a server-signed 8-shift / 72-hour offline quota lease (PRD 04 & Tech 06 §3.1).
     *
     * @return array<string, mixed>
     */
    public function issueQuotaLease(PosDevice $device, Branch $branch): array
    {
        $maxHours = min(PosDeviceAuthService::OFFLINE_LEASE_MAX_HOURS, max(1, (int) ($branch->offline_sales_limit_hours ?? 72)));
        $issuedAt = now()->toIso8601String();
        $expiresAt = now()->addHours($maxHours)->toIso8601String();

        $claims = [
            'device_id' => $device->id,
            'tenant_id' => $device->tenant_id,
            'branch_id' => $branch->id,
            'max_shifts' => PosDeviceAuthService::OFFLINE_LEASE_MAX_SHIFTS,
            'max_hours' => $maxHours,
            'void_max_items_per_shift' => PosDeviceAuthService::OFFLINE_VOID_MAX_ITEMS_PER_SHIFT,
            'void_max_amount_per_shift' => PosDeviceAuthService::OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT,
            'discount_max_pct' => PosDeviceAuthService::OFFLINE_DISCOUNT_MAX_PCT,
            'discount_max_amount_per_shift' => PosDeviceAuthService::OFFLINE_DISCOUNT_MAX_AMOUNT_PER_SHIFT,
            'token_ttl_days' => PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS,
            'issued_at' => $issuedAt,
            'expires_at' => $expiresAt,
        ];

        $signature = $this->signLeaseClaims($claims);

        $device->forceFill([
            'offline_lease_issued_at' => Carbon::parse($issuedAt),
            'offline_lease_expires_at' => Carbon::parse($expiresAt),
            'offline_lease_max_shifts' => PosDeviceAuthService::OFFLINE_LEASE_MAX_SHIFTS,
            'offline_lease_signature' => $signature,
        ])->save();

        return [
            ...$claims,
            'signature' => $signature,
        ];
    }

    /**
     * @param  array<string, mixed>  $lease
     */
    public function verifyQuotaLeaseSignature(array $lease): bool
    {
        $sig = (string) ($lease['signature'] ?? '');
        if ($sig === '') {
            return false;
        }

        unset($lease['signature']);

        return hash_equals($this->signLeaseClaims($lease), $sig);
    }

    /**
     * @param  array<string, mixed>  $claims
     */
    private function signLeaseClaims(array $claims): string
    {
        ksort($claims);
        $encoded = json_encode($claims, JSON_THROW_ON_ERROR);

        return hash_hmac('sha256', $encoded, (string) config('app.key'));
    }
}
