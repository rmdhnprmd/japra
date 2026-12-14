<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Support\Facades\DB;

/**
 * Builds the single-branch Manager dashboard summary with zero payroll leakage (PRD 17 §4.3).
 */
final class BranchManagerDashboardBuilder
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly SalesTrendAggregator $salesTrendAggregator,
        private readonly KpiRadarAggregator $kpiRadarAggregator,
        private readonly PosTrafficHeatmapAggregator $posTrafficHeatmapAggregator,
        private readonly MonthlySalesTargetAggregator $monthlySalesTargetAggregator,
        private readonly BranchOperationsAggregator $branchOperationsAggregator,
        private readonly TopProductsAggregator $topProductsAggregator,
        private readonly PaymentMethodMixAggregator $paymentMethodMixAggregator,
        private readonly ProjectDashboardAggregator $projectDashboardAggregator,
    ) {}

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    public function build(Tenant $tenant, User $actor, array $realtimeApprovals): array
    {
        $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($actor->branch_id);
        $tz = $branch->timezone ?: ($tenant->default_timezone ?: 'Asia/Jakarta');
        $todayStartUtc = now()->setTimezone($tz)->startOfDay()->utc();
        $todayEndUtc = now()->setTimezone($tz)->endOfDay()->utc();

        $todayB2b = (float) (DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereNotIn('status', ['DRAFT', 'VOIDED'])
            ->whereBetween('created_at', [$todayStartUtc, $todayEndUtc])
            ->sum('total_amount') ?? 0);

        $todayPos = (float) (DB::table('pos_orders')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->whereBetween('transaction_timestamp', [$todayStartUtc, $todayEndUtc])
            ->sum('total_amount') ?? 0);

        $criticalStock = $this->branchOperationsAggregator->buildCriticalStockItems(
            $tenant->id,
            $branch->id,
            10,
        );

        $lastClosedShift = DB::table('pos_shifts')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('status', ['CLOSED', 'FORCE_CLOSED'])
            ->orderByDesc('closed_at')
            ->first(['id', 'status', 'closing_cash_variance', 'closed_at']);

        $pendingSalesOrders = (int) DB::table('sales_orders')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('status', 'PENDING_APPROVAL')
            ->count();

        $failedSyncCount = (int) DB::table('pos_sync_failed_items')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('item_status', 'FAILED_PENDING')
            ->count();

        $openApBalance = (float) (DB::table('supplier_bills')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('status', ['PENDING_VERIFICATION', 'APPROVED', 'PARTIALLY_PAID'])
            ->selectRaw('COALESCE(SUM(total_amount - paid_amount), 0) as open_ap')
            ->value('open_ap') ?? 0);

        $openArBalance = (float) (DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->selectRaw('COALESCE(SUM(GREATEST(0, total_amount - paid_amount - credited_amount)), 0) as open_ar')
            ->value('open_ar') ?? 0);

        $openShortageClaims = (int) DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->count();

        $activeStaffCount = (int) DB::table('employees')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('status', 'ACTIVE')
            ->count();

        $pendingLeaveCount = (int) DB::table('leave_requests')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('status', 'PENDING')
            ->count();

        $activeModules = array_map('strtoupper', is_array($branch->active_modules) ? $branch->active_modules : []);
        $hasProjectsModule = in_array('PROJECTS', $activeModules, true);
        $projectsSummary = $hasProjectsModule
            ? $this->projectDashboardAggregator->build($tenant->id, $branch->id, null, $tz)
            : null;

        return [
            'view_mode' => 'BRANCH_MANAGER',
            'payroll_data_excluded' => true, // Zero payroll PII guarantee (PRD 17 §4.3)
            'analytics_connection' => $this->tenantContext->connectionName() ?? 'pgsql_read',
            'generated_at' => now()->toIso8601String(),
            'branch' => [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'timezone' => $tz,
            ],
            'kpis' => [
                'today_sales_gross' => $todayB2b + $todayPos,
                'branch_pending_approvals' => $realtimeApprovals['branch_pending'],
                'critical_stock_count' => count($criticalStock),
                'last_shift_cash_variance' => $lastClosedShift !== null ? (float) ($lastClosedShift->closing_cash_variance ?? 0) : null,
                'last_shift_closed_at' => $lastClosedShift?->closed_at ? (string) $lastClosedShift->closed_at : null,
                'pending_sales_orders' => $pendingSalesOrders,
                'pos_failed_sync_count' => $failedSyncCount,
                'open_ap_balance' => round($openApBalance, 4),
                'open_ar_balance' => round($openArBalance, 4),
                'open_shortage_claims_count' => $openShortageClaims,
                'active_staff_count' => $activeStaffCount,
                'pending_leave_requests_count' => $pendingLeaveCount,
            ],
            'critical_stock_items' => $criticalStock,
            'sales_trend_14d' => $this->salesTrendAggregator->build14DayTrend(
                $tenant->id,
                $branch->id,
                $tz,
            ),
            'kpi_radar' => $this->kpiRadarAggregator->buildForBranch(
                $tenant->id,
                $branch->id,
            ),
            'pos_traffic_heatmap' => $this->posTrafficHeatmapAggregator->build4WeekHeatmap(
                $tenant->id,
                $branch->id,
                $tz,
            ),
            'monthly_sales_target' => $this->monthlySalesTargetAggregator->build(
                $tenant->id,
                $branch->id,
                $tz,
                false,
            ),
            'live_shifts' => $this->branchOperationsAggregator->buildLiveShifts(
                $tenant->id,
                $branch->id,
                $tz,
            ),
            'today_attendance' => $this->branchOperationsAggregator->buildTodayAttendance(
                $tenant->id,
                $branch->id,
                $tz,
            ),
            'inbound_queue' => $this->branchOperationsAggregator->buildInboundQueue(
                $tenant->id,
                $branch->id,
            ),
            'top_moving_skus' => $this->topProductsAggregator->buildBranchTopMovingSkus(
                $tenant->id,
                $branch->id,
                7,
            ),
            'payment_method_mix' => $this->paymentMethodMixAggregator->build(
                $tenant->id,
                $branch->id,
                7,
            ),
            'projects_summary' => $projectsSummary,
        ];
    }
}
