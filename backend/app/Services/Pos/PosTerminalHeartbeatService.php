<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Updates POS device queue telemetry, detects clock drift, and reconciles local IndexedDB UUIDs.
 */
final class PosTerminalHeartbeatService
{
    public function __construct(
        private readonly PosPinVerifierPackBuilder $pinPackBuilder,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function heartbeat(Tenant $tenant, User $actor, PosDevice $device, array $data): array
    {
        if (! empty($data['client_time_utc'])) {
            $clientTime = Carbon::parse((string) $data['client_time_utc']);
            $driftSeconds = abs(now()->diffInSeconds($clientTime, false));
            $manualCalibrated = (bool) ($data['manual_clock_calibrated'] ?? false);

            if ($driftSeconds > 900 && ! $manualCalibrated) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_BAD_REQUEST,
                    'block' => new StructuredBlockPayload(
                        ruleCode: SecurityErrorCode::DEVICE_CLOCK_TAMPERED,
                        responseCategory: 'BLOCK',
                        i18nKey: 'security.error.device_clock_tampered',
                        userMessage: 'POS terminal clock differs from server NTP time by more than 15 minutes. Synchronize device time or calibrate offline with Manager PIN + EOEK.',
                        nextStepActor: 'BRANCH_MANAGER',
                        auditMetadata: ['drift_seconds' => $driftSeconds, 'server_time_utc' => now()->toIso8601String()],
                    ),
                ];
            }
        }

        $pendingCount = (int) ($data['pending_queue_count'] ?? $device->pending_queue_count);
        $oldestTx = ! empty($data['oldest_unsynced_tx_at'])
            ? Carbon::parse((string) $data['oldest_unsynced_tx_at'])
            : ($pendingCount > 0 ? $device->oldest_unsynced_tx_at : null);

        $device->forceFill([
            'pending_queue_count' => $pendingCount,
            'oldest_unsynced_tx_at' => $oldestTx,
            'last_synced_at' => now(),
            'token_expires_at' => now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            'active_cashier_user_id' => $actor->id,
        ])->save();

        $candidateUuids = array_values(array_filter(
            (array) ($data['pending_client_uuids'] ?? []),
            static fn ($u): bool => is_string($u) && Uuid::isValid($u),
        ));

        $reconcile = $this->reconcileClientUuids($tenant->id, $device->id, $candidateUuids);
        $pinPack = $this->pinPackBuilder->buildBranchPinVerifiers($tenant, $device->branch_id);

        return [
            'ok' => true,
            'body' => [
                'status' => 'ok',
                'server_time_utc' => now()->toIso8601String(),
                'token_expires_at' => $device->token_expires_at?->toIso8601String(),
                'tenant_status' => $tenant->status,
                'verifiers_version' => $pinPack['verifiers_version'],
                'revoked_manager_ids' => $pinPack['revoked_manager_ids'],
                'committed_client_uuids' => $reconcile['committed_client_uuids'],
                'resolved_client_uuids' => $reconcile['resolved_client_uuids'],
                'quarantined_acknowledged_uuids' => $reconcile['quarantined_acknowledged_uuids'],
            ],
        ];
    }

    /**
     * @param  list<string>  $candidateUuids
     * @return array{committed_client_uuids: list<string>, resolved_client_uuids: list<string>, quarantined_acknowledged_uuids: list<string>}
     */
    public function reconcileClientUuids(string $tenantId, string $deviceId, array $candidateUuids = []): array
    {
        $committed = PosOrder::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->orderByDesc('created_at')
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        $resolved = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('item_status', ['RESOLVED_COMMITTED', 'DISCARDED_SUSPENSE'])
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        // Also include batches fully marked RESOLVED or COMMITTED
        $inboxResolved = PosSyncInbox::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->whereIn('status', ['COMMITTED', 'RESOLVED'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get(['audit_metadata']);

        foreach ($inboxResolved as $ib) {
            $meta = is_array($ib->audit_metadata) ? $ib->audit_metadata : [];
            $resolved = array_merge($resolved, (array) ($meta['resolved_client_uuids'] ?? []));
        }

        $quarantined = DB::table('pos_quarantined_items')
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        return [
            'committed_client_uuids' => array_values(array_unique($committed)),
            'resolved_client_uuids' => array_values(array_unique($resolved)),
            'quarantined_acknowledged_uuids' => array_values(array_unique($quarantined)),
        ];
    }
}
