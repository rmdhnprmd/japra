<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces Device-Bound POS Token, X-POS-Device-Id, ECDSA P-256 DPoP signature verification,
 * Server-Signed Offline Quota Leases (8 shifts / 72h), and Decommissioned device gating.
 */
final class PosDeviceAuthService
{
    public const OFFLINE_VOID_MAX_ITEMS_PER_SHIFT = 3;

    public const OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT = 200000.0;

    public const OFFLINE_DISCOUNT_MAX_PCT = 10.0;

    public const OFFLINE_DISCOUNT_MAX_AMOUNT_PER_SHIFT = 300000.0;

    public const OFFLINE_LEASE_MAX_SHIFTS = 8;

    public const OFFLINE_LEASE_MAX_HOURS = 72;

    public const DEVICE_TOKEN_TTL_DAYS = 7;

    /**
     * @return array{ok: true, device: PosDevice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeDevice(
        Tenant $tenant,
        User $actor,
        Request $request,
        ?string $explicitDeviceId = null,
        bool $allowDecommissioned = false,
    ): array {
        $deviceId = trim((string) ($explicitDeviceId ?: $request->header('X-POS-Device-Id', '')));

        if ($deviceId === '' || ! \Symfony\Component\Uid\Uuid::isValid($deviceId)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::POS_DEVICE_NOT_REGISTERED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.pos_device_not_registered',
                    userMessage: 'This POS terminal is not paired. Ask your Branch Manager or Tenant Admin to pair this device.',
                    nextStepActor: 'BRANCH_MANAGER',
                ),
            ];
        }

        $device = PosDevice::query()
            ->where('tenant_id', $tenant->id)
            ->find($deviceId);

        if (! $device instanceof PosDevice) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::POS_DEVICE_NOT_REGISTERED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.pos_device_not_registered',
                    userMessage: 'POS device registration was not found in this workspace.',
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: ['device_id' => $deviceId],
                ),
            ];
        }

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && $actor->branch_id !== $device->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::BRANCH_CONTEXT_MISMATCH,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.branch_context_mismatch',
                    userMessage: 'This POS device belongs to a different branch.',
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'expected_branch_id' => $actor->branch_id,
                        'requested_branch_id' => $device->branch_id,
                    ],
                ),
            ];
        }

        if ($device->status === 'DECOMMISSIONED' && ! $allowDecommissioned) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::POS_DEVICE_DECOMMISSIONED,
                    responseCategory: RuleCode::POS_DEVICE_DECOMMISSIONED->category(),
                    i18nKey: 'pos.device.decommissioned',
                    userMessage: 'This POS device has been permanently decommissioned. Offline data has been quarantined for Tenant Admin review.',
                    nextStepActor: 'TENANT_ADMIN',
                    auditMetadata: [
                        'device_id' => $device->id,
                        'device_name' => $device->device_name,
                        'decommissioned_at' => $device->decommissioned_at?->toIso8601String(),
                    ],
                ),
            ];
        }

        $dpopHeader = trim((string) $request->header('X-POS-DPoP', ''));
        $isSandboxPlaceholderKey = $device->is_sandbox && $device->device_public_key === 'SANDBOX-ECDSA-P256-KEY';
        if (! $isSandboxPlaceholderKey && ($dpopHeader === '' || ! $this->verifyDpopHeader($device, $request, $dpopHeader))) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'INVALID_POS_DPOP_SIGNATURE',
                'message' => 'Device proof-of-possession (ECDSA P-256 DPoP) signature verification failed or header is missing.',
            ];
        }

        return ['ok' => true, 'device' => $device];
    }

    /**
     * Generates a server-signed 8-shift / 72-hour offline quota lease (PRD 04 & Tech 06 §3.1).
     *
     * @return array<string, mixed>
     */
    public function issueQuotaLease(PosDevice $device, Branch $branch): array
    {
        $maxHours = min(self::OFFLINE_LEASE_MAX_HOURS, max(1, (int) ($branch->offline_sales_limit_hours ?? 72)));
        $issuedAt = now()->toIso8601String();
        $expiresAt = now()->addHours($maxHours)->toIso8601String();

        $claims = [
            'device_id' => $device->id,
            'tenant_id' => $device->tenant_id,
            'branch_id' => $branch->id,
            'max_shifts' => self::OFFLINE_LEASE_MAX_SHIFTS,
            'max_hours' => $maxHours,
            'void_max_items_per_shift' => self::OFFLINE_VOID_MAX_ITEMS_PER_SHIFT,
            'void_max_amount_per_shift' => self::OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT,
            'discount_max_pct' => self::OFFLINE_DISCOUNT_MAX_PCT,
            'discount_max_amount_per_shift' => self::OFFLINE_DISCOUNT_MAX_AMOUNT_PER_SHIFT,
            'token_ttl_days' => self::DEVICE_TOKEN_TTL_DAYS,
            'issued_at' => $issuedAt,
            'expires_at' => $expiresAt,
        ];

        $signature = $this->signLeaseClaims($claims);

        $device->forceFill([
            'offline_lease_issued_at' => Carbon::parse($issuedAt),
            'offline_lease_expires_at' => Carbon::parse($expiresAt),
            'offline_lease_max_shifts' => self::OFFLINE_LEASE_MAX_SHIFTS,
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

    public function verifyEcdsaSignature(string $publicKeyPemOrBase64, string $message, string $signatureBase64): bool
    {
        $pem = $this->normalizePublicKeyPem($publicKeyPemOrBase64);
        $pubKey = openssl_pkey_get_public($pem);
        if ($pubKey === false) {
            return false;
        }

        $rawSig = base64_decode($signatureBase64, true);
        if ($rawSig === false || $rawSig === '') {
            return false;
        }

        $derSig = strlen($rawSig) === 64 ? $this->p1363ToDer($rawSig) : $rawSig;

        return openssl_verify($message, $derSig, $pubKey, OPENSSL_ALGO_SHA256) === 1;
    }

    private function verifyDpopHeader(PosDevice $device, Request $request, string $header): bool
    {
        $decoded = json_decode((string) base64_decode($header, true), true);
        if (! is_array($decoded)) {
            $parts = explode('.', $header, 2);
            if (count($parts) === 2) {
                $decoded = ['ts' => $parts[0], 'sig' => $parts[1]];
            }
        }

        if (! is_array($decoded) || empty($decoded['ts']) || empty($decoded['sig'])) {
            return false;
        }

        $ts = (int) $decoded['ts'];
        if (abs(time() - $ts) > 300) {
            return false;
        }

        $canonical = strtoupper($request->method()).'|/'.$request->path()."|{$device->id}|{$ts}";

        return $this->verifyEcdsaSignature($device->device_public_key, $canonical, (string) $decoded['sig']);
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

    private function normalizePublicKeyPem(string $raw): string
    {
        $trimmed = trim($raw);
        if (str_contains($trimmed, 'BEGIN PUBLIC KEY')) {
            return $trimmed;
        }

        $clean = preg_replace('/\s+/', '', $trimmed) ?? $trimmed;

        return "-----BEGIN PUBLIC KEY-----\n".chunk_split($clean, 64, "\n")."-----END PUBLIC KEY-----\n";
    }

    private function p1363ToDer(string $sig64): string
    {
        $r = substr($sig64, 0, 32);
        $s = substr($sig64, 32, 32);

        $encodeInt = static function (string $bytes): string {
            $trimmed = ltrim($bytes, "\x00");
            if ($trimmed === '') {
                $trimmed = "\x00";
            }
            if ((ord($trimmed[0]) & 0x80) !== 0) {
                $trimmed = "\x00".$trimmed;
            }

            return "\x02".chr(strlen($trimmed)).$trimmed;
        };

        $seq = $encodeInt($r).$encodeInt($s);

        return "\x30".chr(strlen($seq)).$seq;
    }
}
