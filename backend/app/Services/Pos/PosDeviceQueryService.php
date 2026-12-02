<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Services\Workspace\WorkspaceQuotaService;

final class PosDeviceQueryService
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
    ) {}

    /** @return array{data: list<array<string, mixed>>, meta: array<string, mixed>} */
    public function listDevices(Tenant $tenant, ?Branch $branch): array
    {
        $devices = PosDevice::query()
            ->with(['branch:id,code,name', 'activeCashier:id,full_name,staff_id'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('is_sandbox')
            ->orderBy('device_name')
            ->get();

        $openShiftsByDevice = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'OPEN')
            ->with('cashier:id,full_name,staff_id')
            ->get()
            ->keyBy('device_id');

        $payConfig = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
        $entitlements = $this->quotaService->entitlementsForTier($tenant->subscription_tier);

        return [
            'data' => $devices->map(static function (PosDevice $d) use ($openShiftsByDevice): array {
                $openShift = $openShiftsByDevice->get($d->id);

                return [
                    'id' => $d->id,
                    'branch_id' => $d->branch_id,
                    'branch_name' => $d->branch?->name,
                    'branch_code' => $d->branch?->code,
                    'device_name' => $d->device_name,
                    'is_sandbox' => (bool) $d->is_sandbox,
                    'status' => $d->status,
                    'eoek_last4' => $d->eoek_last4,
                    'eoek_version' => (int) $d->eoek_version,
                    'pending_queue_count' => (int) $d->pending_queue_count,
                    'oldest_unsynced_tx_at' => $d->oldest_unsynced_tx_at?->toIso8601String(),
                    'last_synced_at' => $d->last_synced_at?->toIso8601String(),
                    'token_expires_at' => $d->token_expires_at?->toIso8601String(),
                    'last_shift_status' => $d->last_shift_status,
                    'active_cashier_name' => $d->activeCashier?->full_name,
                    'decommissioned_at' => $d->decommissioned_at?->toIso8601String(),
                    'decommission_reason' => $d->decommission_reason,
                    'open_shift' => $openShift ? [
                        'id' => $openShift->id,
                        'shift_number' => $openShift->shift_number,
                        'is_cover_shift' => (bool) $openShift->is_cover_shift,
                        'cover_shift_expires_at' => $openShift->cover_shift_expires_at?->toIso8601String(),
                        'cashier_name' => $openShift->cashier?->full_name,
                        'opened_at' => $openShift->opened_at?->toIso8601String(),
                    ] : null,
                ];
            })->values()->all(),
            'meta' => [
                'max_pos_devices_per_branch' => $entitlements['max_pos_devices_per_branch'],
                'subscription_tier' => $tenant->subscription_tier,
                'xendit_enabled' => $payConfig?->is_enabled ?? false,
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function serializeSummary(PosDevice $d): array
    {
        return [
            'id' => $d->id,
            'branch_id' => $d->branch_id,
            'branch_name' => $d->branch?->name,
            'branch_code' => $d->branch?->code,
            'device_name' => $d->device_name,
            'is_sandbox' => (bool) $d->is_sandbox,
            'status' => $d->status,
            'eoek_last4' => $d->eoek_last4,
            'eoek_version' => (int) $d->eoek_version,
            'token_expires_at' => $d->token_expires_at?->toIso8601String(),
        ];
    }
}
