<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Pos\ManagePosShiftAction;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Synchronizes offline POS shifts, cash drawer events, shift resolution, and offline shift closures.
 */
final class PosOfflineShiftSyncService
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ManagePosShiftAction $shiftManager,
    ) {}

    /**
     * @param  array<string, mixed>  $shiftData
     */
    public function prepareOfflineShift(string $tenantId, Branch $branch, PosDevice $device, array $shiftData): void
    {
        $clientUuid = (string) ($shiftData['client_generated_uuid'] ?? '');
        if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
            return;
        }

        $cashierId = (string) ($shiftData['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');
        if ($cashierId === '') {
            return;
        }

        $shift = $this->findShiftByClientUuid($tenantId, $clientUuid);
        if (! $shift instanceof PosShift) {
            $isCover = (bool) ($shiftData['is_cover_shift'] ?? false);
            $openedAt = Carbon::parse((string) ($shiftData['opened_at'] ?? now()));
            $shift = PosShift::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'cashier_user_id' => $cashierId,
                'client_generated_uuid' => $clientUuid,
                'shift_number' => (string) ($shiftData['shift_number'] ?? $this->numberGenerator->next($tenantId, 'pos_shifts', 'shift_number', 'SH')),
                'is_cover_shift' => $isCover,
                'cover_shift_reason' => $shiftData['cover_shift_reason'] ?? null,
                'cover_shift_expires_at' => $isCover ? $openedAt->copy()->addHours(12) : null,
                'opening_cash_float' => number_format(max(0.0, (float) ($shiftData['opening_cash_float'] ?? 0)), 4, '.', ''),
                'status' => 'OPEN',
                'opened_at' => $openedAt,
                'offline_closed' => false,
                'is_sample_data' => false,
            ]);

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $clientUuid,
                'event_type' => 'OPENED',
                'amount' => number_format(max(0.0, (float) ($shiftData['opening_cash_float'] ?? 0)), 4, '.', ''),
                'actor_id' => $cashierId,
                'notes' => 'Offline shift opened and synced.',
                'is_sample_data' => false,
            ]);
        }

        foreach ((array) ($shiftData['events'] ?? $shiftData['cash_movements'] ?? []) as $ev) {
            if (! is_array($ev)) {
                continue;
            }
            $evUuid = isset($ev['client_generated_uuid']) && Uuid::isValid((string) $ev['client_generated_uuid'])
                ? (string) $ev['client_generated_uuid']
                : null;
            if ($evUuid !== null && PosShiftEvent::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $evUuid)->exists()) {
                continue;
            }
            $evType = strtoupper((string) ($ev['event_type'] ?? 'CASH_IN'));
            if (! in_array($evType, ['CASH_IN', 'CASH_OUT', 'SHIFT_CLOSED_OFFLINE'], true)) {
                continue;
            }

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $evUuid,
                'event_type' => $evType,
                'amount' => number_format(max(0.0, (float) ($ev['amount'] ?? 0)), 4, '.', ''),
                'actor_id' => (string) ($ev['actor_id'] ?? $cashierId),
                'notes' => $ev['notes'] ?? null,
                'is_sample_data' => false,
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $shiftData
     */
    public function finalizeOfflineShiftClose(Tenant $tenant, Branch $branch, PosDevice $device, array $shiftData): void
    {
        if (! in_array(strtoupper((string) ($shiftData['status'] ?? '')), ['CLOSED', 'SHIFT_CLOSED_OFFLINE'], true)) {
            return;
        }

        $clientUuid = (string) ($shiftData['client_generated_uuid'] ?? '');
        if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
            return;
        }

        $shift = $this->findShiftByClientUuid($tenant->id, $clientUuid);
        if (! $shift instanceof PosShift || $shift->status !== 'OPEN') {
            return;
        }

        $closerId = (string) ($shiftData['cashier_user_id'] ?? $shift->cashier_user_id);
        $actor = User::query()->where('tenant_id', $tenant->id)->with('roles')->find($closerId)
            ?? User::query()->where('tenant_id', $tenant->id)->with('roles')->findOrFail($shift->cashier_user_id);

        $this->shiftManager->finalizeOfflineClose($tenant, $branch, $device, $shift, $actor, $shiftData);
    }

    /**
     * @param  array<string, mixed>  $rawOrder
     */
    public function resolveShiftForOrder(string $tenantId, Branch $branch, PosDevice $device, array $rawOrder): PosShift
    {
        if (! empty($rawOrder['pos_shift_id']) && Uuid::isValid((string) $rawOrder['pos_shift_id'])) {
            $byId = PosShift::query()->where('tenant_id', $tenantId)->find((string) $rawOrder['pos_shift_id']);
            if ($byId instanceof PosShift) {
                return $byId;
            }
        }

        $shiftClientUuid = $rawOrder['shift_client_generated_uuid'] ?? $rawOrder['pos_shift_client_uuid'] ?? null;
        if (! empty($shiftClientUuid) && Uuid::isValid((string) $shiftClientUuid)) {
            $byClient = PosShift::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', (string) $shiftClientUuid)->first();
            if ($byClient instanceof PosShift) {
                return $byClient;
            }
        }

        $open = PosShift::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->latest('opened_at')
            ->first();

        if ($open instanceof PosShift) {
            return $open;
        }

        $cashierId = (string) ($rawOrder['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');

        return PosShift::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'device_id' => $device->id,
            'cashier_user_id' => $cashierId,
            'client_generated_uuid' => (string) ($rawOrder['shift_client_generated_uuid'] ?? Uuid::v7()->toRfc4122()),
            'shift_number' => $this->numberGenerator->next($tenantId, 'pos_shifts', 'shift_number', 'SH'),
            'opening_cash_float' => '0.0000',
            'status' => 'OPEN',
            'opened_at' => Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now())),
            'is_sample_data' => false,
        ]);
    }

    private function findShiftByClientUuid(string $tenantId, string $clientUuid): ?PosShift
    {
        return PosShift::query()
            ->where('tenant_id', $tenantId)
            ->where(static fn ($q) => $q->where('client_generated_uuid', $clientUuid)->orWhere('id', $clientUuid))
            ->first();
    }
}
