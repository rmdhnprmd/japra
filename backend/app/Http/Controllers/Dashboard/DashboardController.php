<?php

declare(strict_types=1);

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sprint 2B Role-Aware Dashboard Summary API (PRD 03 §6.2, PRD 16 §4.2, PRD 17 §4):
 * - Historical aggregates execute on pgsql_read (Read-Replica via TenantScope)
 * - Real-time approval badge counts execute on pgsql_write (Primary, zero lag)
 * - Enforces zero payroll leakage on Branch Manager dashboard & Gate 2 escalation volume telemetry (>15/day for 3 business days)
 */
class DashboardController extends Controller
{
    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SodRuleEngine $sodEngine,
        private readonly TenantContext $tenantContext,
    ) {}

    public function summary(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $actor->loadMissing(['roles', 'branch:id,name,code,timezone']);
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $isTa = $actor->isTenantAdmin();
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');
        $requestedBranchId = trim((string) $request->query('branch_id', ''));

        // Single-Branch Scope enforcement for non-TA users (PRD 17 §1.1)
        if (! $isTa && $requestedBranchId !== '' && $actor->branch_id !== null && $requestedBranchId !== $actor->branch_id) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->branchContextMismatch($actor->branch_id, $requestedBranchId),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'dashboard',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        // Real-time primary DB approval counters (zero replication lag)
        $realtimeApprovals = $this->readRealtimeApprovalCounters($tenant->id, $actor, $isTa);

        if ($isTa) {
            return response()->json($this->buildExecutiveTaSummary($tenant, $requestedBranchId, $realtimeApprovals));
        }

        if ($isBm && $actor->branch_id !== null) {
            return response()->json($this->buildBranchManagerSummary($tenant, $actor, $realtimeApprovals));
        }

        return response()->json($this->buildOperationalStaffSummary($tenant, $actor, $realtimeApprovals));
    }

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    private function buildExecutiveTaSummary(Tenant $tenant, string $branchFilter, array $realtimeApprovals): array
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
        $posTotal = (float) ($posQ->sum('total_amount') ?? 0);
        $posTaxTotal = (float) ($posQ->sum('tax_amount') ?? 0);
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
        $members = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->with(['roles.permissions', 'branch:id,name'])
            ->get();

        $sodWarnings = [];
        foreach ($members as $member) {
            if ($member->roles->count() < 2) {
                continue;
            }
            $eval = $this->roleEvaluator->evaluateRoles($member->roles, $tenant->sod_profile);
            if ($eval['conflicts'] !== []) {
                $sodWarnings[] = [
                    'type' => 'ROLE_COMBINATION',
                    'user_name' => $member->full_name,
                    'branch_name' => $member->branch?->name,
                    'summary' => implode(' · ', array_map(
                        static fn (array $c): string => (string) $c['message'],
                        $eval['conflicts'],
                    )),
                ];
            }
        }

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

        foreach ($last3BizDates as $dateStr) {
            $dayStartUtc = Carbon::parse($dateStr, $tz)->startOfDay()->utc();
            $dayEndUtc = Carbon::parse($dateStr, $tz)->endOfDay()->utc();
            $count = (int) DB::table('approval_items')
                ->where('tenant_id', $tenant->id)
                ->where('tier_level', 2)
                ->whereBetween('created_at', [$dayStartUtc, $dayEndUtc])
                ->count();

            $escalationSeries[] = [
                'date' => $dateStr,
                'count' => $count,
            ];

            if ($count <= 15) {
                $allExceed15 = false;
            }
        }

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
            ],
            'cash_by_branch' => $cashByBranch,
            'sod_warnings' => $sodWarnings,
            'top_branches' => $topBranches,
            'sla_compliance_matrix' => $slaByBranch,
            'escalation_telemetry' => [
                'threshold_per_day' => 15,
                'daily_counts_last_3_business_days' => $escalationSeries,
                'show_high_escalation_banner' => $allExceed15,
                'recommendation' => $allExceed15
                    ? 'High escalation volume detected. Consider adjusting Manager Limit or appointing a Deputy Approver to streamline approvals.'
                    : null,
            ],
        ];
    }

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    private function buildBranchManagerSummary(Tenant $tenant, User $actor, array $realtimeApprovals): array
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

        $criticalStock = DB::table('branch_product_stocks as bps')
            ->join('products as p', 'p.id', '=', 'bps.product_id')
            ->where('bps.tenant_id', $tenant->id)
            ->where('bps.branch_id', $branch->id)
            ->whereRaw('bps.on_hand_qty <= bps.min_reorder_level')
            ->where('bps.min_reorder_level', '>', 0)
            ->orderByRaw('(bps.on_hand_qty - bps.min_reorder_level) ASC')
            ->limit(10)
            ->select([
                'p.id as product_id',
                'p.sku',
                'p.name',
                'bps.on_hand_qty',
                'bps.min_reorder_level',
            ])
            ->get()
            ->map(static fn (object $r): array => [
                'product_id' => (string) $r->product_id,
                'sku' => (string) $r->sku,
                'name' => (string) $r->name,
                'on_hand_qty' => (float) $r->on_hand_qty,
                'min_reorder_level' => (float) $r->min_reorder_level,
            ])
            ->all();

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
            ],
            'critical_stock_items' => $criticalStock,
        ];
    }

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    private function buildOperationalStaffSummary(Tenant $tenant, User $actor, array $realtimeApprovals): array
    {
        $roles = $actor->roleCodes();
        $branchId = $actor->branch_id;
        $tasks = [];

        if (in_array('PURCHASING', $roles, true)) {
            $openPo = (int) DB::table('purchase_orders')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['DRAFT', 'APPROVED', 'PARTIALLY_RECEIVED'])
                ->count();
            $tasks[] = [
                'module' => 'PURCHASING',
                'title' => 'Open Purchase Orders',
                'count' => $openPo,
                'href' => '/approvals',
            ];
        }

        if (in_array('WAREHOUSE_STAFF', $roles, true)) {
            $inTransit = (int) DB::table('branch_transfers')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('destination_branch_id', $branchId))
                ->where('status', 'IN_TRANSIT')
                ->count();
            $tasks[] = [
                'module' => 'INVENTORY',
                'title' => 'Inbound Branch Transfers (In-Transit)',
                'count' => $inTransit,
                'href' => '/approvals',
            ];
        }

        if (in_array('SALES_STAFF', $roles, true)) {
            $expiringQuotes = (int) DB::table('sales_quotations')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where('status', 'SENT')
                ->whereBetween('valid_until', [now()->toDateString(), now()->addDays(3)->toDateString()])
                ->count();
            $tasks[] = [
                'module' => 'SALES',
                'title' => 'Quotations Expiring <= 3 Days',
                'count' => $expiringQuotes,
                'href' => '/approvals',
            ];
        }

        if (in_array('ACCOUNTANT', $roles, true)) {
            $apDueSoon = (int) DB::table('supplier_bills')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['VERIFIED', 'APPROVED', 'PARTIALLY_PAID'])
                ->where('due_date', '<=', now()->addDays(7)->toDateString())
                ->count();
            $tasks[] = [
                'module' => 'FINANCE',
                'title' => 'Supplier Bills Due <= 7 Days',
                'count' => $apDueSoon,
                'href' => '/approvals',
            ];
        }

        $tasks[] = [
            'module' => 'APPROVALS',
            'title' => 'My Active Submissions',
            'count' => $realtimeApprovals['my_submissions'],
            'href' => '/approvals',
        ];

        return [
            'view_mode' => 'OPERATIONAL_STAFF',
            'analytics_connection' => $this->tenantContext->connectionName() ?? 'pgsql_read',
            'generated_at' => now()->toIso8601String(),
            'roles' => $roles,
            'kpis' => [
                'my_active_submissions' => $realtimeApprovals['my_submissions'],
            ],
            'tasks' => $tasks,
        ];
    }

    /**
     * Reads real-time approval badge counts directly from PostgreSQL Primary (pgsql_write)
     * with zero replication lag (PRD 16 §4.2 & §7.2), unless running inside a read-only support session.
     *
     * @return array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}
     */
    private function readRealtimeApprovalCounters(string $tenantId, User $actor, bool $isTa): array
    {
        $connName = $this->tenantContext->isSupportSession() ? 'pgsql_read' : 'pgsql_write';
        $conn = DB::connection($connName);

        // If we are already on the exact same connection with an active TenantScope transaction, query directly
        if ($connName === ($this->tenantContext->connectionName() ?? 'pgsql_write') && $conn->transactionLevel() > 0) {
            return $this->queryApprovalCountsOn($conn, $tenantId, $actor, $isTa);
        }

        return $conn->transaction(function () use ($conn, $tenantId, $actor, $isTa): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            return $this->queryApprovalCountsOn($conn, $tenantId, $actor, $isTa);
        });
    }

    /**
     * @return array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}
     */
    private function queryApprovalCountsOn(\Illuminate\Database\Connection $conn, string $tenantId, User $actor, bool $isTa): array
    {
        $taEscalations = (int) $conn->table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('tier_level', 2)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->count();

        $taOverdue = (int) $conn->table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('tier_level', 2)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->whereNull('sla_paused_at')
            ->where('sla_due_at', '<', now())
            ->count();

        $branchPending = 0;
        if (! $isTa && $actor->branch_id !== null) {
            $branchPending = (int) $conn->table('approval_items')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $actor->branch_id)
                ->where('tier_level', 1)
                ->where('status', 'PENDING')
                ->count();
        }

        $mySubmissions = (int) $conn->table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('maker_user_id', $actor->id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->count();

        return [
            'ta_escalations' => $taEscalations,
            'ta_overdue' => $taOverdue,
            'branch_pending' => $branchPending,
            'my_submissions' => $mySubmissions,
        ];
    }
}
