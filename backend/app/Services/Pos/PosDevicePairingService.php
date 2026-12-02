<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles POS terminal pairing, PIN verification, quota checks, and EOEK issuance.
 */
final class PosDevicePairingService
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly PinSecurityService $pinSecurity,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, device: PosDevice, eoek: string, device_token: string, quota_lease: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function pairDevice(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $pinFailure = $this->verifyPairingPin($actor, $data);
        if ($pinFailure !== null) {
            return $pinFailure;
        }

        $fingerprint = trim((string) $data['device_fingerprint']);
        $existingActive = PosDevice::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_fingerprint', $fingerprint)
            ->where('status', '!=', 'DECOMMISSIONED')
            ->first();

        $entitlements = $this->quotaService->entitlementsForTier($tenant->subscription_tier);
        $maxDevices = $entitlements['max_pos_devices_per_branch'];

        if (! $existingActive instanceof PosDevice && $maxDevices !== null) {
            $activeCount = PosDevice::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('is_sandbox', false)
                ->where('status', '!=', 'DECOMMISSIONED')
                ->count();

            if ($activeCount >= $maxDevices) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'error' => 'POS_DEVICE_QUOTA_EXCEEDED',
                    'message' => "Branch POS device quota reached ({$activeCount}/{$maxDevices} for {$entitlements['tier']} plan). Upgrade your plan or decommission an unused device.",
                ];
            }
        }

        $eoek = strtoupper(Str::random(16));
        $pubKey = trim((string) ($data['device_public_key'] ?? 'ECDSA-P256-PENDING'));
        $thumbprint = hash('sha256', $pubKey);

        /** @var array{device: PosDevice, lease: array<string, mixed>, token: string} $res */
        $res = DB::transaction(function () use ($tenant, $branch, $actor, $data, $existingActive, $fingerprint, $pubKey, $thumbprint, $eoek, $ipAddress): array {
            $expiresAt = now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS);

            if ($existingActive instanceof PosDevice) {
                $existingActive->forceFill([
                    'branch_id' => $branch->id,
                    'device_name' => trim((string) $data['device_name']),
                    'device_public_key' => $pubKey,
                    'public_key_thumbprint' => $thumbprint,
                    'status' => 'ACTIVE',
                    'token_expires_at' => $expiresAt,
                    'eoek_hash' => Hash::make($eoek),
                    'eoek_last4' => substr($eoek, -4),
                    'eoek_version' => (int) $existingActive->eoek_version + 1,
                    'eoek_rotated_at' => now(),
                    'app_version' => $data['app_version'] ?? '1.0.0',
                    'paired_by' => $actor->id,
                ])->save();
                $device = $existingActive;
            } else {
                $device = PosDevice::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'device_name' => trim((string) $data['device_name']),
                    'device_fingerprint' => $fingerprint,
                    'device_public_key' => $pubKey,
                    'public_key_thumbprint' => $thumbprint,
                    'is_sandbox' => false,
                    'status' => 'ACTIVE',
                    'token_expires_at' => $expiresAt,
                    'eoek_hash' => Hash::make($eoek),
                    'eoek_last4' => substr($eoek, -4),
                    'eoek_version' => 1,
                    'app_version' => $data['app_version'] ?? '1.0.0',
                    'paired_by' => $actor->id,
                    'is_sample_data' => false,
                ]);
            }

            $sanctumToken = $actor->createToken(
                "pos-device:{$device->id}",
                ['pos:operate', "pos:device:{$device->id}"],
                $expiresAt,
            )->plainTextToken;

            $device->forceFill([
                'device_token_hash' => hash('sha256', $sanctumToken),
                'active_cashier_user_id' => $actor->id,
            ])->save();

            $lease = $this->deviceAuth->issueQuotaLease($device, $branch);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_DEVICE_PAIRED',
                targetType: 'pos_device',
                targetId: $device->id,
                auditMetadata: [
                    'device_name' => $device->device_name,
                    'eoek_last4' => $device->eoek_last4,
                    'eoek_version' => $device->eoek_version,
                ],
                ipAddress: $ipAddress,
            );

            return ['device' => $device->fresh('branch'), 'lease' => $lease, 'token' => $sanctumToken];
        });

        return [
            'ok' => true,
            'device' => $res['device'],
            'eoek' => $eoek,
            'device_token' => $res['token'],
            'quota_lease' => $res['lease'],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function verifyPairingPin(User $actor, array $data): ?array
    {
        $actor->loadMissing('roles');

        if ($actor->isTenantAdmin()) {
            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, trim((string) ($data['online_pin'] ?? '')));
            if (! $pinCheck['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                    'message' => (string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required to pair a POS device.'),
                ];
            }

            return null;
        }

        $bmPin = trim((string) ($data['manager_pin'] ?? ''));
        if ($bmPin === '' || ! $this->pinSecurity->verifyPosPin($actor, $bmPin)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_MANAGER_PIN',
                'message' => 'Valid 6-digit Branch Manager POS PIN is required to pair a POS terminal.',
            ];
        }

        return null;
    }
}
