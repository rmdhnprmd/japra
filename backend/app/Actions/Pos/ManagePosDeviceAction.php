<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosDeviceDecommissionService;
use App\Services\Pos\PosDeviceLifecycleService;
use App\Services\Pos\PosDevicePairingService;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages POS device pairing, Trial Sandbox device lifecycle, EOEK rotation,
 * and High-Risk Force Decommission of lost/stolen POS tablets (PRD 04, PRD 16, Tech 06 §3).
 */
final class ManagePosDeviceAction
{
    public function __construct(
        private readonly PosDevicePairingService $pairingService,
        private readonly PosDeviceLifecycleService $lifecycleService,
        private readonly PosDeviceDecommissionService $decommissionService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, device: PosDevice, eoek: string, device_token: string, quota_lease: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function pairDevice(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->pairingService->pairDevice($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * Provisions or retrieves the virtual SANDBOX-POS-01 device during Trial evaluation (PRD 04).
     *
     * @return array{ok: true, device: PosDevice, quota_lease: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function provisionSandbox(Tenant $tenant, Branch $branch, User $actor): array
    {
        return $this->lifecycleService->provisionSandbox($tenant, $branch, $actor);
    }

    /**
     * Rotates the 16-character Emergency Offline Export Key and broadcasts PosDeviceKeyRotatedEvent.
     *
     * @return array{ok: true, device: PosDevice, eoek: string}
     */
    public function rotateEoek(Tenant $tenant, User $actor, PosDevice $device, ?string $ipAddress = null): array
    {
        return $this->lifecycleService->rotateEoek($tenant, $actor, $device, $ipAddress);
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
        return $this->decommissionService->forceDecommission($tenant, $actor, $device, $data, $ipAddress);
    }
}
