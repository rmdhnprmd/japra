<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Events\Pos\PosDeviceKeyRotatedEvent;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\HighRiskActionGate;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages POS device pairing, Trial Sandbox device lifecycle, EOEK rotation,
 * and High-Risk Force Decommission of lost/stolen POS tablets (PRD 04, PRD 16, Tech 06 §3).
 */
final class ManagePosDeviceAction
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly PinSecurityService $pinSecurity,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly HighRiskActionGate $highRiskGate,
        private readonly LedgerPostingService $ledger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, device: PosDevice, eoek: string, device_token: string, quota_lease: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function pairDevice(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $actor->loadMissing('roles');
        $isTa = $actor->isTenantAdmin();

        if ($isTa) {
            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, trim((string) ($data['online_pin'] ?? '')));
            if (! $pinCheck['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                    'message' => (string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required to pair a POS device.'),
                ];
            }
        } else {
            $bmPin = trim((string) ($data['manager_pin'] ?? ''));
            if ($bmPin === '' || ! $this->pinSecurity->verifyPosPin($actor, $bmPin)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_MANAGER_PIN',
                    'message' => 'Valid 6-digit Branch Manager POS PIN is required to pair a POS terminal.',
                ];
            }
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

    /**
     * High-risk Force Decommission Lost POS Device (requires TA 2FA + outside 24h PIN cooling + verified Auditor + Online PIN).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, device: PosDevice, adhoc_opname_id: string}|array{ok: false, response: Response}
     */
    public function forceDecommission(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'response' => response()->json([
                    'error' => 'TENANT_ADMIN_REQUIRED',
                    'message' => 'Only Tenant Admin may execute Force Decommission Lost POS Device.',
                ], Response::HTTP_FORBIDDEN),
            ];
        }

        if ($device->status === 'DECOMMISSIONED') {
            return [
                'ok' => false,
                'response' => response()->json([
                    'error' => 'ALREADY_DECOMMISSIONED',
                    'message' => 'POS device is already decommissioned.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY),
            ];
        }

        $gateFailure = $this->highRiskGate->verify(
            tenant: $tenant,
            actor: $actor,
            actionName: 'Force Decommission Lost POS Device',
            onlinePin: trim((string) ($data['online_pin'] ?? '')),
            targetType: 'pos_device',
            targetId: $device->id,
            ipAddress: $ipAddress,
            requireAuditorEmail: true,
        );

        if ($gateFailure !== null) {
            return ['ok' => false, 'response' => $gateFailure];
        }

        $expectedCash = round((float) ($data['expected_unreconciled_cash'] ?? 0), 4);
        $reason = trim((string) $data['reason']);

        $opnameId = DB::transaction(function () use ($tenant, $actor, $device, $expectedCash, $reason, $ipAddress): string {
            $openShifts = PosShift::query()
                ->where('tenant_id', $tenant->id)
                ->where('device_id', $device->id)
                ->where('status', 'OPEN')
                ->lockForUpdate()
                ->get();

            foreach ($openShifts as $shift) {
                $shift->forceFill([
                    'status' => 'FORCE_CLOSED',
                    'closed_at' => now(),
                    'closed_by' => $actor->id,
                    'close_notes' => "Force closed on device decommission: {$reason}",
                ])->save();

                PosShiftEvent::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $shift->branch_id,
                    'pos_shift_id' => $shift->id,
                    'event_type' => 'FORCE_CLOSED',
                    'amount' => '0.0000',
                    'actor_id' => $actor->id,
                    'notes' => "Device decommissioned: {$reason}",
                    'is_sample_data' => false,
                ]);
            }

            if ($expectedCash > 0.0001) {
                $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $device->branch_id,
                    actorId: $actor->id,
                    sourceType: 'POS_DEVICE_DECOMMISSION',
                    sourceId: $device->id,
                    description: "Unreconciled cash suspense for decommissioned device {$device->device_name}",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::POS_DEVICE_LOSS_SUSPENSE, 'debit' => $expectedCash, 'memo' => "Unreconciled POS Device Loss / Suspense ({$device->device_name})"],
                        ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $expectedCash, 'memo' => 'Remove unrecovered POS drawer cash'],
                    ],
                );
            }

            // Revoke Sanctum tokens bound to active cashier or device
            if ($device->active_cashier_user_id !== null) {
                DB::table('personal_access_tokens')
                    ->where('tokenable_id', $device->active_cashier_user_id)
                    ->where('name', 'like', "%:{$device->id}")
                    ->delete();
            }

            $device->forceFill([
                'status' => 'DECOMMISSIONED',
                'last_shift_status' => 'FORCE_CLOSED',
                'device_token_hash' => null,
                'decommissioned_by' => $actor->id,
                'decommissioned_at' => now(),
                'decommission_reason' => $reason,
                'expected_unreconciled_cash' => number_format($expectedCash, 4, '.', ''),
            ])->save();

            $opname = StockOpname::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $device->branch_id,
                'opname_number' => $this->numberGenerator->next($tenant->id, 'stock_opnames', 'opname_number', 'OPN'),
                'status' => 'IN_PROGRESS',
                'started_at' => now(),
                'notes' => "Ad-hoc shrinkage opname triggered by Force Decommission of {$device->device_name}: {$reason}",
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_DEVICE_FORCE_DECOMMISSIONED',
                targetType: 'pos_device',
                targetId: $device->id,
                auditMetadata: [
                    'reason' => $reason,
                    'expected_unreconciled_cash' => $expectedCash,
                    'adhoc_opname_id' => $opname->id,
                ],
                ipAddress: $ipAddress,
            );

            return $opname->id;
        });

        return ['ok' => true, 'device' => $device->fresh('branch'), 'adhoc_opname_id' => $opnameId];
    }
}
