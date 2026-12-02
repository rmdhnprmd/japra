<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\RuleCode;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosOrderAnomalyAudit;
use App\Models\PosQuarantinedItem;
use App\Models\PosShift;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\QuarantinedOfflineBatch;
use App\Services\SecurityAuditLogger;
use Symfony\Component\Uid\Uuid;

/**
 * Records POS sync failed items, anomaly audits, and stale (>30d) quarantine batches.
 */
final class PosSyncAuditAndQuarantineService
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $rawOrder
     */
    public function recordFailedItem(
        PosSyncInbox $inbox,
        string $branchId,
        string $clientUuid,
        string $receiptNumber,
        string $errorCode,
        string $reason,
        array $rawOrder,
        ?PosShift $shift = null,
    ): void {
        if (PosSyncFailedItem::query()->where('tenant_id', $inbox->tenant_id)->where('pos_sync_inbox_id', $inbox->id)->where('client_generated_uuid', $clientUuid)->exists()) {
            return;
        }

        PosSyncFailedItem::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $inbox->tenant_id,
            'branch_id' => $branchId,
            'pos_sync_inbox_id' => $inbox->id,
            'client_generated_uuid' => $clientUuid,
            'receipt_number' => $receiptNumber,
            'error_code' => $errorCode,
            'failure_reason' => $reason,
            'item_status' => 'FAILED_PENDING',
            'payload' => array_merge($rawOrder, [
                'is_cover_shift' => $shift?->is_cover_shift ?? (bool) ($rawOrder['is_cover_shift'] ?? false),
            ]),
        ]);
    }

    /**
     * @param  array<string, mixed>  $details
     */
    public function upsertAnomalyAudit(
        string $tenantId,
        string $branchId,
        string $posOrderId,
        ?string $shiftId,
        ?string $cashierId,
        string $ruleCode,
        float $discrepancyAmount,
        array $details,
        ?string $revokedAuthorizerId = null,
        mixed $pinRevokedAt = null,
    ): void {
        $exists = PosOrderAnomalyAudit::query()
            ->where('tenant_id', $tenantId)
            ->where('pos_order_id', $posOrderId)
            ->where('rule_code', $ruleCode)
            ->exists();

        if ($exists) {
            return;
        }

        PosOrderAnomalyAudit::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_order_id' => $posOrderId,
            'pos_shift_id' => $shiftId,
            'cashier_user_id' => $cashierId,
            'rule_code' => $ruleCode,
            'status' => 'PENDING_AUDIT',
            'revoked_authorizer_id' => $revokedAuthorizerId,
            'pin_revoked_at' => $pinRevokedAt,
            'discrepancy_amount' => number_format($discrepancyAmount, 4, '.', ''),
            'details' => $details,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $cashierId,
            eventType: $ruleCode,
            ruleCode: in_array($ruleCode, array_column(RuleCode::cases(), 'value'), true) ? $ruleCode : null,
            targetType: 'pos_order',
            targetId: $posOrderId,
            auditMetadata: $details,
        );
    }

    /**
     * @param  list<array{uuid: string, receipt: string, raw: array<string, mixed>}>  $staleItems
     * @return list<string>
     */
    public function quarantineStaleItems(string $tenantId, Branch $branch, PosDevice $device, array $staleItems): array
    {
        if ($staleItems === []) {
            return [];
        }

        $qBatch = QuarantinedOfflineBatch::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'device_id' => $device->id,
            'quarantine_batch_id' => Uuid::v7()->toRfc4122(),
            'reason_code' => 'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
            'status' => 'PENDING_REVIEW',
            'payload' => ['orders' => array_column($staleItems, 'raw')],
            'receipt_count' => count($staleItems),
            'total_amount' => array_sum(array_map(static fn (array $s): float => (float) ($s['raw']['total_amount'] ?? 0), $staleItems)),
        ]);

        $quarantinedUuids = [];
        foreach ($staleItems as $s) {
            if (! PosQuarantinedItem::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $s['uuid'])->exists()) {
                PosQuarantinedItem::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branch->id,
                    'device_id' => $device->id,
                    'quarantined_batch_ref_id' => $qBatch->id,
                    'client_generated_uuid' => $s['uuid'],
                    'receipt_number' => $s['receipt'],
                    'reason_code' => 'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
                    'status' => 'PENDING_REVIEW',
                    'payload' => $s['raw'],
                ]);
            }
            $quarantinedUuids[] = $s['uuid'];
        }

        return $quarantinedUuids;
    }
}
