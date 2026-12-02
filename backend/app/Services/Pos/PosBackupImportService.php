<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosQuarantinedItem;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Imports encrypted `.japra-pos-backup` files into `quarantined_offline_batches` and `pos_quarantined_items`.
 */
final class PosBackupImportService
{
    public function __construct(
        private readonly PosBackupEnvelopeService $backupEnvelope,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: QuarantinedOfflineBatch, imported_items: int, duplicate_skipped: int, envelope_verified: bool}|array{ok: false, status: int, error: string, message: string}
     */
    public function import(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $rawContent = (string) ($data['backup_content'] ?? '');
        $unpacked = $this->backupEnvelope->unpack($rawContent, $device);
        if (! $unpacked['ok']) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => $unpacked['error'], 'message' => $unpacked['message']];
        }

        $payload = $unpacked['payload'];
        $orders = (array) ($payload['orders'] ?? []);
        $qBatchUuid = (string) ($data['quarantine_batch_id'] ?? ($payload['backup_id'] ?? Uuid::v7()->toRfc4122()));
        $reasonCode = $device->status === 'DECOMMISSIONED' ? 'POS_DEVICE_DECOMMISSIONED' : 'RECOVERED_OFFLINE_PENDING_REVIEW';

        $res = DB::transaction(function () use ($tenant, $actor, $device, $data, $payload, $orders, $qBatchUuid, $reasonCode, $ipAddress): array {
            $batch = QuarantinedOfflineBatch::query()
                ->where('tenant_id', $tenant->id)
                ->where('quarantine_batch_id', $qBatchUuid)
                ->first();

            if (! $batch instanceof QuarantinedOfflineBatch) {
                $batch = QuarantinedOfflineBatch::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'quarantine_batch_id' => $qBatchUuid,
                    'reason_code' => $reasonCode,
                    'status' => 'PENDING_REVIEW',
                    'payload' => $payload,
                    'receipt_count' => count($orders),
                    'total_amount' => array_sum(array_map(static fn ($o): float => is_array($o) ? (float) ($o['total_amount'] ?? 0) : 0.0, $orders)),
                    'notes' => $data['notes'] ?? 'Imported via .japra-pos-backup emergency recovery',
                ]);
            }

            $imported = 0;
            $skipped = 0;

            foreach ($orders as $o) {
                if (! is_array($o) || empty($o['client_generated_uuid']) || ! Uuid::isValid((string) $o['client_generated_uuid'])) {
                    continue;
                }
                $cUuid = (string) $o['client_generated_uuid'];
                $alreadyInOrders = PosOrder::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists();
                $alreadyQuarantined = PosQuarantinedItem::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists();

                if ($alreadyInOrders || $alreadyQuarantined) {
                    $skipped++;

                    continue;
                }

                PosQuarantinedItem::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'quarantined_batch_ref_id' => $batch->id,
                    'client_generated_uuid' => $cUuid,
                    'receipt_number' => (string) ($o['receipt_number'] ?? 'OFF-BCK'),
                    'reason_code' => $reasonCode,
                    'status' => 'PENDING_REVIEW',
                    'payload' => $o,
                ]);
                $imported++;
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_EMERGENCY_BACKUP_IMPORTED',
                targetType: 'quarantined_offline_batch',
                targetId: $batch->id,
                auditMetadata: ['imported_items' => $imported, 'duplicate_skipped' => $skipped, 'reason_code' => $reasonCode],
                ipAddress: $ipAddress,
            );

            return ['batch' => $batch->fresh('items'), 'imported' => $imported, 'skipped' => $skipped];
        });

        return [
            'ok' => true,
            'batch' => $res['batch'],
            'imported_items' => $res['imported'],
            'duplicate_skipped' => $res['skipped'],
            'envelope_verified' => $unpacked['envelope_verified'],
        ];
    }
}
