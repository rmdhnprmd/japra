<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\Tenant;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\TenantContext;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Builds the Executive Tenant Admin dashboard summary (PRD 03 §6.2 & PRD 16 §4.2).
 */
final class ExecutiveDashboardBuilder
{
    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly TenantContext $tenantContext,
        private readonly SalesTrendAggregator $salesTrendAggregator,
        private readonly KpiRadarAggregator $kpiRadarAggregator,
        private readonly PosTrafficHeatmapAggregator $posTrafficHeatmapAggregator,
        private readonly MonthlySalesTargetAggregator $monthlySalesTargetAggregator,
        private readonly ExecutiveFinanceInsightsAggregator $financeInsightsAggregator,
        private readonly TopProductsAggregator $topProductsAggregator,
        private readonly PosRiskMonitorAggregator $posRiskMonitorAggregator,
        private readonly PaymentMethodMixAggregator $paymentMethodMixAggregator,
    ) {}

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    public function build(Tenant $tenant, string $branchFilter, array $realtimeApprovals): array
    {
        $since30d = now()->subDays(30);

        // 1. Consolidated sales (sales_invoices + pos_orders - credit_notes) per PRD 03 §6.2 KPI matrix
        $invQ = DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->whereNotIn('status', ['DRAFT', 'VOIDED'])
            ->where('created_at', '>=', $since30d);

        $posQ = DB::table('pos_orders')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->where('transaction_timestamp', '>=', $since30d);

        $cnQ = DB::table('credit_notes')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['APPROVED', 'POSTED'])
            ->where('created_at', '>=', $since30d);

        if ($branchFilter !== '') {
            $invQ->where('branch_id', $branchFilter);
            $posQ->where('branch_id', $branchFilter);
            $cnQ->where('branch_id', $branchFilter);
        }

        $b2bTotal = (float) ($invQ->sum('total_amount') ?? 0);
        $posTotals = $posQ
            ->selectRaw('COALESCE(SUM(total_amount), 0) as pos_total, COALESCE(SUM(tax_amount), 0) as pos_tax')
            ->first();
        $posTotal = (float) ($posTotals?->pos_total ?? 0);
        $posTaxTotal = (float) ($posTotals?->pos_tax ?? 0);
        $cnTotal = (float) ($cnQ->sum('total_amount') ?? 0);

        $grossSales30d = max(0.0, $b2bTotal + $posTotal - $cnTotal);
        $netSales30d = max(0.0, $grossSales30d - $posTaxTotal);

        // 2. Cash & Bank balance per active branch
        $cashByBranch = DB::table('branches as b')
            ->leftJoin('cash_bank_accounts as cba', static function ($join): void {
                $join->on('cba.branch_id', '=', 'b.id')
                    ->on('cba.tenant_id', '=', 'b.tenant_id');
            })
            ->where('b.tenant_id', $tenant->id)
            ->where('b.status', 'ACTIVE')
            ->when($branchFilter !== '', static fn ($q) => $q->where('b.id', $branchFilter))
            ->groupBy('b.id', 'b.code', 'b.name')
            ->orderBy('b.name')
            ->selectRaw('b.id as branch_id, b.code as branch_code, b.name as branch_name, COALESCE(SUM(cba.balance), 0) as total_balance')
            ->get()
            ->map(static fn (object $row): array => [
                'branch_id' => (string) $row->branch_id,
                'branch_code' => (string) $row->branch_code,
                'branch_name' => (string) $row->branch_name,
                'total_balance' => (float) $row->total_balance,
            ])
            ->all();

        // 3. Active SoD warnings (risky multi-role users + 7-day SINGLE_OWNER_OVERRIDE logs)
        $sodWarnings = array_map(
            static fn (array $entry): array => [
                'type' => 'ROLE_COMBINATION',
                'user_name' => $entry['full_name'],
                'branch_name' => $entry['branch_name'],
                'summary' => implode(' · ', array_map(
                    static fn (array $c): string => (string) $c['message'],
                    $entry['conflicts'],
                )),
            ],
            $this->roleEvaluator->scanWorkspaceConflicts($tenant),
        );

        $overrideLogs7d = DB::table('activity_logs')
            ->where('tenant_id', $tenant->id)
            ->where('rule_code', 'SINGLE_OWNER_OVERRIDE')
            ->where('created_at', '>=', now()->subDays(7))
            ->count();

        // 4. Overdue branches count & SLA compliance matrix per branch
        $overdueBranchesCount = (int) DB::table('approval_items')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->whereNull('sla_paused_at')
            ->where('sla_due_at', '<', now())
            ->distinct('branch_id')
            ->count('branch_id');

        $slaByBranch = DB::table('branches as b')
            ->leftJoin('approval_items as ai', static function ($join): void {
                $join->on('ai.branch_id', '=', 'b.id')
                    ->on('ai.tenant_id', '=', 'b.tenant_id');
            })
            ->where('b.tenant_id', $tenant->id)
            ->where('b.status', 'ACTIVE')
            ->groupBy('b.id', 'b.code', 'b.name')
            ->orderBy('b.name')
            ->selectRaw("
                b.id as branch_id,
                b.code as branch_code,
                b.name as branch_name,
                COUNT(ai.id) as total_items,
                COUNT(ai.id) FILTER (WHERE ai.status IN ('PENDING', 'ESCALATED') AND ai.sla_paused_at IS NULL AND ai.sla_due_at < CURRENT_TIMESTAMP) as overdue_items,
                COUNT(ai.id) FILTER (WHERE ai.status = 'APPROVED' AND (ai.decided_at IS NULL OR ai.decided_at <= ai.sla_due_at)) as on_time_approved
            ")
            ->get()
            ->map(static function (object $row): array {
                $total = (int) $row->total_items;
                $overdue = (int) $row->overdue_items;
                $onTime = (int) $row->on_time_approved;
                $rate = $total > 0 ? round((($total - $overdue) / $total) * 100, 1) : 100.0;

                return [
                    'branch_id' => (string) $row->branch_id,
                    'branch_code' => (string) $row->branch_code,
                    'branch_name' => (string) $row->branch_name,
                    'total_items' => $total,
                    'overdue_items' => $overdue,
                    'on_time_approved' => $onTime,
                    'sla_compliance_pct' => $rate,
                ];
            })
            ->all();

        // 5. Top branches by 30d revenue
        $topBranches = DB::table('branches as b')
            ->leftJoin('sales_invoices as si', static function ($join) use ($since30d): void {
                $join->on('si.branch_id', '=', 'b.id')
                    ->on('si.tenant_id', '=', 'b.tenant_id')
                    ->whereNotIn('si.status', ['DRAFT', 'VOIDED'])
                    ->where('si.created_at', '>=', $since30d);
            })
            ->where('b.tenant_id', $tenant->id)
            ->where('b.status', 'ACTIVE')
            ->groupBy('b.id', 'b.code', 'b.name')
            ->selectRaw('b.id as branch_id, b.code as branch_code, b.name as branch_name, COALESCE(SUM(si.total_amount), 0) as revenue_30d')
            ->orderByDesc('revenue_30d')
            ->limit(10)
            ->get()
            ->map(static fn (object $r): array => [
                'branch_id' => (string) $r->branch_id,
                'branch_code' => (string) $r->branch_code,
                'branch_name' => (string) $r->branch_name,
                'revenue_30d' => (float) $r->revenue_30d,
            ])
            ->all();

        // 6. Gate 2 Escalation Telemetry (>15/day for 3 consecutive business days) — PRD 03 §6.2
        $last3BizDates = $this->slaCalculator->recentBusinessDates($tenant, 3);
        $tz = $tenant->default_timezone ?: 'Asia/Jakarta';
        $escalationSeries = [];
        $allExceed15 = count($last3BizDates) === 3;

        $escalationCountsByDay = [];
        if ($last3BizDates !== []) {
            $sortedDates = $last3BizDates;
            sort($sortedDates);
            $rangeStartUtc = Carbon::parse($sortedDates[0], $tz)->startOfDay()->utc();
            $rangeEndUtc = Carbon::parse($sortedDates[count($sortedDates) - 1], $tz)->endOfDay()->utc();

            $rows = DB::table('approval_items')
                ->where('tenant_id', $tenant->id)
                ->where('tier_level', 2)
                ->whereBetween('created_at', [$rangeStartUtc, $rangeEndUtc])
                ->selectRaw("TO_CHAR(created_at AT TIME ZONE ?, 'YYYY-MM-DD') as day, COUNT(*) as cnt", [$tz])
                ->groupBy('day')
                ->get();

            foreach ($rows as $row) {
                $escalationCountsByDay[(string) $row->day] = (int) $row->cnt;
            }
        }

        foreach ($last3BizDates as $dateStr) {
            $count = $escalationCountsByDay[$dateStr] ?? 0;

            $escalationSeries[] = [
                'date' => $dateStr,
                'count' => $count,
            ];

            if ($count <= 15) {
                $allExceed15 = false;
            }
        }

        $openApBalance = (float) (DB::table('supplier_bills')
            ->where('tenant_id', $tenant->id)
            ->when($branchFilter !== '', static fn ($q) => $q->where('branch_id', $branchFilter))
            ->whereIn('status', ['PENDING_VERIFICATION', 'APPROVED', 'PARTIALLY_PAID'])
            ->selectRaw('COALESCE(SUM(total_amount - paid_amount), 0) as open_ap')
            ->value('open_ap') ?? 0);

        $openArBalance = (float) (DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->when($branchFilter !== '', static fn ($q) => $q->where('branch_id', $branchFilter))
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->selectRaw('COALESCE(SUM(GREATEST(0, total_amount - paid_amount - credited_amount)), 0) as open_ar')
            ->value('open_ar') ?? 0);

        $openShortageClaims = (int) DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenant->id)
            ->when($branchFilter !== '', static fn ($q) => $q->where('branch_id', $branchFilter))
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->count();

        $activeEmployeesCount = (int) DB::table('employees')
            ->where('tenant_id', $tenant->id)
            ->when($branchFilter !== '', static fn ($q) => $q->where('branch_id', $branchFilter))
            ->where('status', 'ACTIVE')
            ->count();

        $pendingPayrollBatchesCount = (int) DB::table('payroll_batches')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [
                'DRAFT',
                'SUBMITTED',
                'VERIFIED',
                'VERIFIED_BY_ACCOUNTANT',
                'PENDING_APPROVAL',
                'AWAITING_AUDITOR_SIGN_OFF',
                'APPROVED_FOR_DISBURSEMENT',
                'PARTIALLY_FAILED_DISBURSEMENT',
            ])
            ->count();

        $awaitingAuditorOversightCount = (int) DB::table('payroll_batches')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'AWAITING_AUDITOR_SIGN_OFF')
            ->count();

        $branchTz = $branchFilter !== ''
            ? (string) (DB::table('branches')
                ->where('tenant_id', $tenant->id)
                ->where('id', $branchFilter)
                ->value('timezone') ?: $tz)
            : $tz;

        return [
            'view_mode' => 'EXECUTIVE_TA',
            'analytics_connection' => $this->tenantContext->connectionName() ?? 'pgsql_read',
            'generated_at' => now()->toIso8601String(),
            'kpis' => [
                'consolidated_sales_30d_gross' => $grossSales30d,
                'consolidated_sales_30d_net' => $netSales30d,
                'escalation_queue_count' => $realtimeApprovals['ta_escalations'],
                'escalation_overdue_count' => $realtimeApprovals['ta_overdue'],
                'total_cash_bank_balance' => array_sum(array_column($cashByBranch, 'total_balance')),
                'active_sod_warnings_count' => count($sodWarnings) + $overrideLogs7d,
                'single_owner_overrides_7d' => $overrideLogs7d,
                'overdue_branches_count' => $overdueBranchesCount,
                'open_ap_balance' => round($openApBalance, 4),
                'open_ar_balance' => round($openArBalance, 4),
                'open_shortage_claims_count' => $openShortageClaims,
                'active_employees_count' => $activeEmployeesCount,
                'pending_payroll_batches_count' => $pendingPayrollBatchesCount,
                'awaiting_auditor_oversight_count' => $awaitingAuditorOversightCount,
            ],
            'cash_by_branch' => $cashByBranch,
            'sod_warnings' => $sodWarnings,
            'top_branches' => $topBranches,
            'sla_compliance_matrix' => $slaByBranch,
            'sales_trend_14d' => $this->salesTrendAggregator->build14DayTrend(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                $tz,
            ),
            'kpi_radar' => $this->kpiRadarAggregator->buildForExecutive(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                count($sodWarnings) + $overrideLogs7d,
            ),
            'pos_traffic_heatmap' => $branchFilter !== ''
                ? $this->posTrafficHeatmapAggregator->build4WeekHeatmap(
                    $tenant->id,
                    $branchFilter,
                    $branchTz,
                )
                : null,
            'monthly_sales_target' => $this->monthlySalesTargetAggregator->build(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                $branchTz,
                true,
            ),
            'ar_ap_aging' => $this->financeInsightsAggregator->buildArApAging(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                $tz,
            ),
            'top_products_30d' => $this->topProductsAggregator->buildExecutiveTopProducts(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                30,
            ),
            'pos_risk_monitor' => $this->posRiskMonitorAggregator->build(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                30,
            ),
            'closing_readiness' => $this->financeInsightsAggregator->buildClosingReadiness(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                $tz,
            ),
            'payment_method_mix' => $this->paymentMethodMixAggregator->build(
                $tenant->id,
                $branchFilter !== '' ? $branchFilter : null,
                30,
            ),
            'escalation_telemetry' => [
                'threshold_per_day' => 15,
                'daily_counts_last_3_business_days' => $escalationSeries,
                'show_high_escalation_banner' => $allExceed15,
                'recommendation' => $allExceed15
                    ? 'Raise the Manager Limit or appoint a Deputy Approver to clear the backlog.'
                    : null,
            ],
        ];
    }
}
