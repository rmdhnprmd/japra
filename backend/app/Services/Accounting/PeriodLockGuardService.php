<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Data\StructuredBlockPayload;
use App\Enums\PeriodLockErrorCode;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * 0-Override 3 Pre-Lock Period Guards (PRD 05 §6.7.1 & PRD 18 §8.1):
 * 1. PRE_LOCK_POS_OPEN_SHIFT
 * 2. PRE_LOCK_UNSYNCED_OFFLINE_TX
 * 3. PRE_LOCK_PENDING_ANOMALIES
 */
final class PeriodLockGuardService
{
    /**
     * @return array{ok: true}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function validatePreLock(string $tenantId, string $branchId, string $yearMonth): array
    {
        // Guard 1: Any OPEN POS cashier shift in the branch
        $openShifts = DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'OPEN')
            ->get(['id', 'device_id', 'opened_at']);

        if ($openShifts->isNotEmpty()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'block' => new StructuredBlockPayload(
                    ruleCode: PeriodLockErrorCode::PRE_LOCK_POS_OPEN_SHIFT,
                    responseCategory: 'BLOCK',
                    i18nKey: 'accounting.pre_lock.pos_open_shift',
                    userMessage: sprintf(
                        'Cannot lock period %s: %d POS cashier shift(s) are still OPEN. Close all shifts before locking (0-override).',
                        $yearMonth,
                        $openShifts->count(),
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'open_shift_count' => $openShifts->count(),
                    ],
                ),
            ];
        }

        // Guard 2: Active POS devices (token valid or within 7 days) with unsynced offline queue
        $unsyncedDevices = DB::table('pos_devices')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'ACTIVE')
            ->where('pending_queue_count', '>', 0)
            ->where('token_expires_at', '>=', now()->subDays(7))
            ->get(['id', 'device_name', 'pending_queue_count']);

        if ($unsyncedDevices->isNotEmpty()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'block' => new StructuredBlockPayload(
                    ruleCode: PeriodLockErrorCode::PRE_LOCK_UNSYNCED_OFFLINE_TX,
                    responseCategory: 'BLOCK',
                    i18nKey: 'accounting.pre_lock.unsynced_offline_tx',
                    userMessage: sprintf(
                        'Cannot lock period %s: %d active POS device(s) still have unsynced offline transactions (0-override).',
                        $yearMonth,
                        $unsyncedDevices->count(),
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'devices' => $unsyncedDevices->map(static fn ($d): array => [
                            'id' => $d->id,
                            'device_name' => $d->device_name,
                            'pending_queue_count' => (int) $d->pending_queue_count,
                        ])->all(),
                    ],
                ),
            ];
        }

        // Guard 3: Failed sync items, Quarantined batches, Concurrent opname reviews, or Pending anomaly audits
        $failedSyncCount = (int) DB::table('pos_sync_inbox')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'FAILED')
            ->count();

        $quarantinedCount = (int) DB::table('quarantined_offline_batches')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'PENDING_REVIEW')
            ->count();

        $concurrentOpnameCount = (int) DB::table('opname_concurrent_offline_reviews')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'PENDING_REVIEW')
            ->count();

        $pendingAnomalyAudits = (int) DB::table('pos_order_anomaly_audits')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'PENDING_AUDIT')
            ->count();

        $totalAnomalies = $failedSyncCount + $quarantinedCount + $concurrentOpnameCount + $pendingAnomalyAudits;
        if ($totalAnomalies > 0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'block' => new StructuredBlockPayload(
                    ruleCode: PeriodLockErrorCode::PRE_LOCK_PENDING_ANOMALIES,
                    responseCategory: 'BLOCK',
                    i18nKey: 'accounting.pre_lock.pending_anomalies',
                    userMessage: sprintf(
                        'Cannot lock period %s: %d pending sync/quarantine/opname/anomaly audit item(s) remain unresolved (0-override).',
                        $yearMonth,
                        $totalAnomalies,
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'failed_sync_count' => $failedSyncCount,
                        'quarantined_count' => $quarantinedCount,
                        'concurrent_opname_count' => $concurrentOpnameCount,
                        'pending_anomaly_audits' => $pendingAnomalyAudits,
                    ],
                ),
            ];
        }

        return ['ok' => true];
    }
}

