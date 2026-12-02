<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Events\Pos\PosDeviceKeyRotatedEvent;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Trial Sandbox POS device provisioning and EOEK key rotation.
 */
final class PosDeviceLifecycleService
{
    public function __construct(
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Provisions or retrieves the virtual SANDBOX-POS-01 device during Trial evaluation (PRD 04).
     *
     * @return array{ok: true, device: PosDevice, quota_lease: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function provisionSandbox(Tenant $tenant, Branch $branch, User $actor): array
    {
        if ($tenant->status !== 'TRIAL') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'SANDBOX_TRIAL_ONLY',
                'message' => 'Virtual SANDBOX-POS-01 terminal is only available during Trial mode.',
            ];
        }

        $device = PosDevice::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('is_sandbox', true)
            ->where('status', 'ACTIVE')
            ->first();

        if (! $device instanceof PosDevice) {
            $eoek = 'SANDBOXEOEK00001';
            $device = PosDevice::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'device_name' => 'SANDBOX-POS-01',
                'device_fingerprint' => 'sandbox-'.substr($tenant->id, 0, 8).'-'.substr($branch->id, 0, 4),
                'device_public_key' => 'SANDBOX-ECDSA-P256-KEY',
                'public_key_thumbprint' => hash('sha256', 'sandbox-'.$tenant->id.'-'.$branch->id),
                'is_sandbox' => true,
                'status' => 'ACTIVE',
                'token_expires_at' => now()->addDays(7),
                'eoek_hash' => Hash::make($eoek),
                'eoek_last4' => '0001',
                'eoek_version' => 1,
                'paired_by' => $actor->id,
                'active_cashier_user_id' => $actor->id,
            ]);
        }

        $lease = $this->deviceAuth->issueQuotaLease($device, $branch);

        return ['ok' => true, 'device' => $device->fresh('branch'), 'quota_lease' => $lease];
    }

    /**
     * Rotates the 16-character Emergency Offline Export Key and broadcasts PosDeviceKeyRotatedEvent.
     *
     * @return array{ok: true, device: PosDevice, eoek: string}
     */
    public function rotateEoek(Tenant $tenant, User $actor, PosDevice $device, ?string $ipAddress = null): array
    {
        $eoek = strtoupper(Str::random(16));
        $rotatedAt = now();

        DB::transaction(function () use ($tenant, $actor, $device, $eoek, $rotatedAt, $ipAddress): void {
            $nextVersion = (int) $device->eoek_version + 1;
            $device->forceFill([
                'eoek_hash' => Hash::make($eoek),
                'eoek_last4' => substr($eoek, -4),
                'eoek_version' => $nextVersion,
                'eoek_rotated_at' => $rotatedAt,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_EOEK_ROTATED',
                targetType: 'pos_device',
                targetId: $device->id,
                auditMetadata: [
                    'eoek_version' => $nextVersion,
                    'eoek_last4' => $device->eoek_last4,
                ],
                ipAddress: $ipAddress,
            );

            event(new PosDeviceKeyRotatedEvent(
                tenantId: $tenant->id,
                deviceId: $device->id,
                eoekVersion: $nextVersion,
                eoekLast4: (string) $device->eoek_last4,
                rotatedAt: $rotatedAt->toIso8601String(),
            ));
        });

        return ['ok' => true, 'device' => $device->fresh('branch'), 'eoek' => $eoek];
    }
}
