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
     * Evaluates the 3 0-Override Pre-Lock Guards in read-only mode so callers can inspect readiness
     * or enforce blocks from one shared query source.
     *
     * @return array{
     *   open_shifts_count: int,
     *   unsynced_devices: list<array{id: string, device_name: string, pending_queue_count: int}>,
     *   failed_sync_count: int,
     *   quarantined_count: int,
     *   concurrent_opname_count: int,
     *   pending_anomaly_audits: int,
     *   total_anomalies: int,
     *   checklist: list<array<string, mixed>>
     * }
     */
    public function evaluateGuards(string $tenantId, string $branchId): array
    {
        $openShiftsCount = (int) DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'OPEN')
            ->count();

        $unsyncedDevices = DB::table('pos_devices')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'ACTIVE')
            ->where('pending_queue_count', '>', 0)
            ->where('token_expires_at', '>=', now()->subDays(7))
            ->get(['id', 'device_name', 'pending_queue_count'])
            ->map(static fn ($d): array => [
                'id' => (string) $d->id,
                'device_name' => (string) $d->device_name,
                'pending_queue_count' => (int) $d->pending_queue_count,
            ])
            ->values()
            ->all();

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
        $unsyncedCount = count($unsyncedDevices);

        return [
            'open_shifts_count' => $openShiftsCount,
            'unsynced_devices' => $unsyncedDevices,
            'failed_sync_count' => $failedSyncCount,
            'quarantined_count' => $quarantinedCount,
            'concurrent_opname_count' => $concurrentOpnameCount,
            'pending_anomaly_audits' => $pendingAnomalyAudits,
            'total_anomalies' => $totalAnomalies,
            'checklist' => [
                [
                    'key' => 'open_pos_shifts',
                    'passed' => $openShiftsCount === 0,
                    'count' => $openShiftsCount,
                    'label' => 'Open POS Shifts',
                    'detail' => $openShiftsCount === 0
                        ? 'All POS cashier shifts in this branch are closed.'
                        : sprintf('%d POS cashier shift(s) still OPEN in this branch.', $openShiftsCount),
                ],
                [
                    'key' => 'unsynced_offline_devices',
                    'passed' => $unsyncedCount === 0,
                    'count' => $unsyncedCount,
                    'label' => 'Unsynced Offline POS Devices',
                    'detail' => $unsyncedCount === 0
                        ? 'No active POS devices with pending offline queue.'
                        : sprintf('%d active POS device(s) have pending offline queue items.', $unsyncedCount),
                ],
                [
                    'key' => 'pending_anomalies',
                    'passed' => $totalAnomalies === 0,
                    'count' => $totalAnomalies,
                    'failed_sync_count' => $failedSyncCount,
                    'quarantined_count' => $quarantinedCount,
                    'concurrent_opname_count' => $concurrentOpnameCount,
                    'pending_anomaly_audits' => $pendingAnomalyAudits,
                    'label' => 'Pending Sync / Anomaly Audits',
                    'detail' => $totalAnomalies === 0
                        ? 'No failed syncs, quarantine batches, concurrent opname reviews, or pending anomaly audits.'
                        : sprintf('%d unresolved sync/quarantine/opname/anomaly audit item(s).', $totalAnomalies),
                ],
            ],
        ];
    }

    /**
     * Non-mutating checklist helper for AccountingPeriodController::show().
     *
     * @return list<array<string, mixed>>
     */
    public function inspectChecklist(string $tenantId, string $branchId, string $yearMonth): array
    {
        return $this->evaluateGuards($tenantId, $branchId)['checklist'];
    }

    /**
     * @return array{ok: true}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function validatePreLock(string $tenantId, string $branchId, string $yearMonth): array
    {
        $guards = $this->evaluateGuards($tenantId, $branchId);

        if ($guards['open_shifts_count'] > 0) {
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
                        $guards['open_shifts_count'],
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'open_shift_count' => $guards['open_shifts_count'],
                    ],
                ),
            ];
        }

        if ($guards['unsynced_devices'] !== []) {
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
                        count($guards['unsynced_devices']),
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'devices' => $guards['unsynced_devices'],
                    ],
                ),
            ];
        }

        if ($guards['total_anomalies'] > 0) {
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
                        $guards['total_anomalies'],
                    ),
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'failed_sync_count' => $guards['failed_sync_count'],
                        'quarantined_count' => $guards['quarantined_count'],
                        'concurrent_opname_count' => $guards['concurrent_opname_count'],
                        'pending_anomaly_audits' => $guards['pending_anomaly_audits'],
                    ],
                ),
            ];
        }

        return ['ok' => true];
    }
}
