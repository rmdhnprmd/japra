<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\PosDevice;
use App\Models\PosQuarantinedItem;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Quarantines offline POS sync batches uploaded from decommissioned devices and commits
 * the quarantine records durably before returning HTTP 403.
 */
final class QuarantineDecommissionedBatchAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function handle(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        array $payload,
        ?string $ipAddress = null,
    ): array {
        $qBatchId = Uuid::v7()->toRfc4122();
        $orders = (array) ($payload['orders'] ?? []);

        $qBatch = QuarantinedOfflineBatch::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $device->branch_id,
            'device_id' => $device->id,
            'quarantine_batch_id' => $qBatchId,
            'reason_code' => 'POS_DEVICE_DECOMMISSIONED',
            'status' => 'PENDING_REVIEW',
            'payload' => $payload,
            'receipt_count' => count($orders),
            'total_amount' => array_sum(array_map(static fn ($o): float => is_array($o) ? (float) ($o['total_amount'] ?? 0) : 0.0, $orders)),
        ]);

        $acknowledged = [];
        foreach ($orders as $o) {
            if (! is_array($o) || empty($o['client_generated_uuid']) || ! Uuid::isValid((string) $o['client_generated_uuid'])) {
                continue;
            }
            $cUuid = (string) $o['client_generated_uuid'];
            if (! PosQuarantinedItem::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists()) {
                PosQuarantinedItem::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'quarantined_batch_ref_id' => $qBatch->id,
                    'client_generated_uuid' => $cUuid,
                    'receipt_number' => (string) ($o['receipt_number'] ?? 'OFF-QUAR'),
                    'reason_code' => 'POS_DEVICE_DECOMMISSIONED',
                    'status' => 'PENDING_REVIEW',
                    'payload' => $o,
                ]);
            }
            $acknowledged[] = $cUuid;
        }

        // Persist quarantine durably despite returning HTTP 403 (TenantScope rolls back on >=400 if level > 0)
        $conn = DB::connection('pgsql_write');
        if ($conn->transactionLevel() > 0) {
            $conn->commit();
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $device->branch_id,
            actorId: $actor->id,
            eventType: 'POS_DECOMMISSIONED_BATCH_QUARANTINED',
            ruleCode: RuleCode::POS_DEVICE_DECOMMISSIONED->value,
            targetType: 'quarantined_offline_batch',
            targetId: $qBatch->id,
            auditMetadata: ['quarantine_batch_id' => $qBatch->id, 'receipt_count' => count($acknowledged)],
            ipAddress: $ipAddress,
        );

        $this->notifications->notifyRoles($tenant->id, ['BRANCH_MANAGER'], [
            'category' => 'POS_SYNC',
            'severity' => 'DANGER',
            'title' => "Batch POS Terkarantina: {$device->device_name}",
            'body' => count($acknowledged)." struk dari perangkat nonaktif {$device->device_name} masuk karantina dan butuh peninjauan.",
            'action_url' => '/pos',
            'target_type' => 'quarantined_offline_batch',
            'target_id' => $qBatch->id,
            'metadata' => [
                'device_id' => $device->id,
                'receipt_count' => count($acknowledged),
            ],
        ], branchId: $device->branch_id, includeTenantAdmins: true);

        $block = new StructuredBlockPayload(
            ruleCode: RuleCode::POS_DEVICE_DECOMMISSIONED,
            responseCategory: RuleCode::POS_DEVICE_DECOMMISSIONED->category(),
            i18nKey: 'pos.device.decommissioned',
            userMessage: 'This POS device has been decommissioned. Uploaded receipts were placed into Quarantine for Tenant Admin review.',
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'quarantine_batch_id' => $qBatch->id,
                'quarantined_acknowledged_uuids' => $acknowledged,
            ],
        );

        return ['http_status' => Response::HTTP_FORBIDDEN, 'body' => $block->toArray()];
    }
}
