<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Builds Executive finance widgets: AR/AP Aging Breakdown and Finance & Closing Readiness.
 */
final class ExecutiveFinanceInsightsAggregator
{
    /**
     * @return array{
     *   ar_total: float,
     *   ap_total: float,
     *   ar_overdue_total: float,
     *   ap_overdue_total: float,
     *   ar_overdue_count: int,
     *   ap_overdue_count: int,
     *   buckets: list<array{
     *     key: string,
     *     label: string,
     *     ar_amount: float,
     *     ap_amount: float,
     *     ar_count: int,
     *     ap_count: int
     *   }>
     * }
     */
    public function buildArApAging(string $tenantId, ?string $branchId, string $tz): array
    {
        $today = now()->setTimezone($tz)->toDateString();

        $bucketDefs = [
            'current' => 'Current',
            'days_1_30' => '1–30d',
            'days_31_60' => '31–60d',
            'days_over_60' => '> 60d',
        ];

        $buckets = [];
        foreach ($bucketDefs as $key => $label) {
            $buckets[$key] = [
                'key' => $key,
                'label' => $label,
                'ar_amount' => 0.0,
                'ap_amount' => 0.0,
                'ar_count' => 0,
                'ap_count' => 0,
            ];
        }

        $arRows = DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->selectRaw("
                CASE
                    WHEN due_date IS NULL OR due_date >= ?::date THEN 'current'
                    WHEN (?::date - due_date) <= 30 THEN 'days_1_30'
                    WHEN (?::date - due_date) <= 60 THEN 'days_31_60'
                    ELSE 'days_over_60'
                END as bucket_key,
                COUNT(*) as doc_count,
                COALESCE(SUM(GREATEST(0, total_amount - paid_amount - credited_amount)), 0) as open_amount
            ", [$today, $today, $today])
            ->groupBy('bucket_key')
            ->get();

        foreach ($arRows as $row) {
            $key = (string) $row->bucket_key;
            if (isset($buckets[$key])) {
                $buckets[$key]['ar_amount'] = round((float) $row->open_amount, 2);
                $buckets[$key]['ar_count'] = (int) $row->doc_count;
            }
        }

        $apRows = DB::table('supplier_bills')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['PENDING_VERIFICATION', 'APPROVED', 'PARTIALLY_PAID'])
            ->selectRaw("
                CASE
                    WHEN due_date IS NULL OR due_date >= ?::date THEN 'current'
                    WHEN (?::date - due_date) <= 30 THEN 'days_1_30'
                    WHEN (?::date - due_date) <= 60 THEN 'days_31_60'
                    ELSE 'days_over_60'
                END as bucket_key,
                COUNT(*) as doc_count,
                COALESCE(SUM(GREATEST(0, total_amount - paid_amount)), 0) as open_amount
            ", [$today, $today, $today])
            ->groupBy('bucket_key')
            ->get();

        foreach ($apRows as $row) {
            $key = (string) $row->bucket_key;
            if (isset($buckets[$key])) {
                $buckets[$key]['ap_amount'] = round((float) $row->open_amount, 2);
                $buckets[$key]['ap_count'] = (int) $row->doc_count;
            }
        }

        $arTotal = 0.0;
        $apTotal = 0.0;
        $arOverdueTotal = 0.0;
        $apOverdueTotal = 0.0;
        $arOverdueCount = 0;
        $apOverdueCount = 0;

        foreach ($buckets as $key => $b) {
            $arTotal += $b['ar_amount'];
            $apTotal += $b['ap_amount'];
            if ($key !== 'current') {
                $arOverdueTotal += $b['ar_amount'];
                $apOverdueTotal += $b['ap_amount'];
                $arOverdueCount += $b['ar_count'];
                $apOverdueCount += $b['ap_count'];
            }
        }

        return [
            'ar_total' => round($arTotal, 2),
            'ap_total' => round($apTotal, 2),
            'ar_overdue_total' => round($arOverdueTotal, 2),
            'ap_overdue_total' => round($apOverdueTotal, 2),
            'ar_overdue_count' => $arOverdueCount,
            'ap_overdue_count' => $apOverdueCount,
            'buckets' => array_values($buckets),
        ];
    }

    /**
     * @return array{
     *   period_year_month: string,
     *   period_label: string,
     *   status: 'READY'|'ATTENTION'|'ACTION_REQUIRED',
     *   open_periods_count: int,
     *   locked_periods_count: int,
     *   reopen_requests_count: int,
     *   unreconciled_banks_count: int,
     *   reconciled_30d_count: int,
     *   pending_payout_batches_count: int,
     *   pending_payout_amount: float
     * }
     */
    public function buildClosingReadiness(string $tenantId, ?string $branchId, string $tz): array
    {
        $nowLocal = now()->setTimezone($tz);
        $currentYm = $nowLocal->format('Y-m');
        $periodLabel = $nowLocal->format('M Y');

        $periodRows = DB::table('accounting_periods')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('period_year_month', $currentYm)
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as cnt')
            ->pluck('cnt', 'status')
            ->all();

        $openPeriods = (int) ($periodRows['OPEN'] ?? 0);
        $lockedPeriods = (int) ($periodRows['LOCKED'] ?? 0);
        $reopenRequests = (int) ($periodRows['REOPENED_48H'] ?? 0)
            + (int) ($periodRows['PENDING_COMPLIANCE_CLEARANCE'] ?? 0);

        $unreconciledBanks = (int) DB::table('bank_reconciliations')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
            ->count();

        $reconciled30d = (int) DB::table('bank_reconciliations')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'RECONCILED')
            ->where('reconciled_at', '>=', now()->subDays(30))
            ->count();

        $payoutStats = DB::table('payout_batches')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotIn('status', ['COMPLETED', 'DISBURSED', 'CANCELLED', 'REJECTED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $pendingPayouts = (int) ($payoutStats->cnt ?? 0);
        $pendingPayoutAmount = round((float) ($payoutStats->total_amount ?? 0), 2);

        $status = 'READY';
        if ($reopenRequests > 0 || $unreconciledBanks > 0) {
            $status = 'ACTION_REQUIRED';
        } elseif ($pendingPayouts > 0 || $openPeriods > 0) {
            $status = 'ATTENTION';
        }

        return [
            'period_year_month' => $currentYm,
            'period_label' => $periodLabel,
            'status' => $status,
            'open_periods_count' => $openPeriods,
            'locked_periods_count' => $lockedPeriods,
            'reopen_requests_count' => $reopenRequests,
            'unreconciled_banks_count' => $unreconciledBanks,
            'reconciled_30d_count' => $reconciled30d,
            'pending_payout_batches_count' => $pendingPayouts,
            'pending_payout_amount' => $pendingPayoutAmount,
        ];
    }
}
