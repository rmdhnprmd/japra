<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates POS loss-prevention & anomaly telemetry (voids, refunds, anomaly audits, shortage claims).
 */
final class PosRiskMonitorAggregator
{
    /**
     * @return array{
     *   window_days: int,
     *   voids_count: int,
     *   voids_amount: float,
     *   revoked_pin_voids_count: int,
     *   refunds_count: int,
     *   refunds_amount: float,
     *   pending_refunds_count: int,
     *   pending_anomalies_count: int,
     *   anomaly_discrepancy_amount: float,
     *   open_shortage_claims_count: int,
     *   open_shortage_amount: float,
     *   recent_alerts: list<array{
     *     id: string,
     *     type: 'ANOMALY'|'REFUND'|'VOID',
     *     title: string,
     *     branch_name: string,
     *     amount: float,
     *     status: string,
     *     occurred_at: string
     *   }>
     * }
     */
    public function build(string $tenantId, ?string $branchId, int $windowDays = 30): array
    {
        $since = now()->subDays($windowDays);

        $voidStats = DB::table('pos_voids')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('voided_at', '>=', $since)
            ->selectRaw('
                COUNT(*) as cnt,
                COALESCE(SUM(voided_amount), 0) as total_amount,
                COUNT(*) FILTER (WHERE was_revoked_pin = true) as revoked_cnt
            ')
            ->first();

        $refundStats = DB::table('pos_refunds')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('created_at', '>=', $since)
            ->selectRaw("
                COUNT(*) as cnt,
                COALESCE(SUM(refund_amount), 0) as total_amount,
                COUNT(*) FILTER (WHERE status = 'PENDING_APPROVAL') as pending_cnt
            ")
            ->first();

        $anomalyStats = DB::table('pos_order_anomaly_audits')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'PENDING_AUDIT')
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(discrepancy_amount), 0) as total_amount')
            ->first();

        $shortageStats = DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(remaining_balance), 0) as total_amount')
            ->first();

        $recentAlerts = [];

        $pendingAnomalies = DB::table('pos_order_anomaly_audits as a')
            ->join('branches as b', 'b.id', '=', 'a.branch_id')
            ->where('a.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('a.branch_id', $branchId))
            ->where('a.status', 'PENDING_AUDIT')
            ->orderByDesc('a.created_at')
            ->limit(3)
            ->select(['a.id', 'a.rule_code', 'b.name as branch_name', 'a.discrepancy_amount', 'a.created_at'])
            ->get();

        foreach ($pendingAnomalies as $row) {
            $recentAlerts[] = [
                'id' => (string) $row->id,
                'type' => 'ANOMALY',
                'title' => match ((string) $row->rule_code) {
                    'REVOKED_MANAGER_PIN_USED_OFFLINE' => 'Revoked PIN used offline',
                    'QRIS_LATE_SETTLEMENT_CONFLICT' => 'QRIS settlement conflict',
                    'FLAG_MANUAL_CLOCK_CALIBRATED' => 'Manual clock calibration',
                    default => 'POS anomaly audit',
                },
                'branch_name' => (string) $row->branch_name,
                'amount' => round((float) $row->discrepancy_amount, 2),
                'status' => 'Pending Audit',
                'occurred_at' => (string) $row->created_at,
            ];
        }

        if (count($recentAlerts) < 3) {
            $needed = 3 - count($recentAlerts);
            $pendingRefunds = DB::table('pos_refunds as r')
                ->join('branches as b', 'b.id', '=', 'r.branch_id')
                ->where('r.tenant_id', $tenantId)
                ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('r.branch_id', $branchId))
                ->where('r.created_at', '>=', $since)
                ->orderByDesc('r.created_at')
                ->limit($needed)
                ->select(['r.id', 'r.refund_number', 'b.name as branch_name', 'r.refund_amount', 'r.status', 'r.created_at'])
                ->get();

            foreach ($pendingRefunds as $row) {
                $recentAlerts[] = [
                    'id' => (string) $row->id,
                    'type' => 'REFUND',
                    'title' => 'Refund '.(string) $row->refund_number,
                    'branch_name' => (string) $row->branch_name,
                    'amount' => round((float) $row->refund_amount, 2),
                    'status' => str_replace('_', ' ', ucwords(strtolower((string) $row->status), '_')),
                    'occurred_at' => (string) $row->created_at,
                ];
            }
        }

        return [
            'window_days' => $windowDays,
            'voids_count' => (int) ($voidStats->cnt ?? 0),
            'voids_amount' => round((float) ($voidStats->total_amount ?? 0), 2),
            'revoked_pin_voids_count' => (int) ($voidStats->revoked_cnt ?? 0),
            'refunds_count' => (int) ($refundStats->cnt ?? 0),
            'refunds_amount' => round((float) ($refundStats->total_amount ?? 0), 2),
            'pending_refunds_count' => (int) ($refundStats->pending_cnt ?? 0),
            'pending_anomalies_count' => (int) ($anomalyStats->cnt ?? 0),
            'anomaly_discrepancy_amount' => round((float) ($anomalyStats->total_amount ?? 0), 2),
            'open_shortage_claims_count' => (int) ($shortageStats->cnt ?? 0),
            'open_shortage_amount' => round((float) ($shortageStats->total_amount ?? 0), 2),
            'recent_alerts' => $recentAlerts,
        ];
    }
}
