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
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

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

    public function __construct(
        private readonly PosDeviceCryptoVerifier $cryptoVerifier,
        private readonly PosDeviceQuotaLeaseService $quotaLeaseService,
    ) {}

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

        if ($deviceId === '' || ! Uuid::isValid($deviceId)) {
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
        if (! $isSandboxPlaceholderKey && ($dpopHeader === '' || ! $this->cryptoVerifier->verifyDpopHeader($device, $request, $dpopHeader))) {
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
        return $this->quotaLeaseService->issueQuotaLease($device, $branch);
    }

    /**
     * @param  array<string, mixed>  $lease
     */
    public function verifyQuotaLeaseSignature(array $lease): bool
    {
        return $this->quotaLeaseService->verifyQuotaLeaseSignature($lease);
    }

    public function verifyEcdsaSignature(string $publicKeyPemOrBase64, string $message, string $signatureBase64): bool
    {
        return $this->cryptoVerifier->verifyEcdsaSignature($publicKeyPemOrBase64, $message, $signatureBase64);
    }
}
