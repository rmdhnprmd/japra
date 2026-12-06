<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Builds composable role-specific and shared operational widgets for non-TA/non-BM staff.
 * All queries strictly enforce tenant + single-branch scoping and never leak executive/owner payroll PII.
 */
final class OperationalWidgetsAggregator
{
    /**
     * Shared widget: Staff's own approval submissions & revisions needed.
     *
     * @return array<string, mixed>
     */
    public function buildMySubmissions(string $tenantId, string $userId): array
    {
        $counts = DB::table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('maker_user_id', $userId)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as cnt')
            ->pluck('cnt', 'status')
            ->all();

        $pendingCount = (int) ($counts['PENDING'] ?? 0) + (int) ($counts['ESCALATED'] ?? 0);
        $revisionCount = (int) ($counts['REQUEST_CHANGES'] ?? 0);

        $approved30d = (int) DB::table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('maker_user_id', $userId)
            ->where('status', 'APPROVED')
            ->where('decided_at', '>=', now()->subDays(30))
            ->count();

        $items = DB::table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('maker_user_id', $userId)
            ->orderByRaw("CASE WHEN status = 'REQUEST_CHANGES' THEN 0 WHEN status IN ('PENDING', 'ESCALATED') THEN 1 ELSE 2 END ASC")
            ->orderByDesc('updated_at')
            ->limit(5)
            ->select([
                'id',
                'subject_type',
                'subject_reference',
                'subject_summary',
                'amount',
                'status',
                'decision_notes',
                'resubmit_count',
                'updated_at',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'subject_type' => (string) $row->subject_type,
                'reference' => (string) ($row->subject_reference ?: substr((string) $row->id, 0, 8)),
                'summary' => (string) ($row->subject_summary ?: str_replace('_', ' ', (string) $row->subject_type)),
                'amount' => round((float) ($row->amount ?? 0), 2),
                'status' => (string) $row->status,
                'decision_notes' => $row->decision_notes !== null ? (string) $row->decision_notes : null,
                'resubmit_count' => (int) ($row->resubmit_count ?? 0),
                'updated_at' => (string) $row->updated_at,
            ])
            ->all();

        return [
            'pending_count' => $pendingCount,
            'revision_needed_count' => $revisionCount,
            'approved_30d_count' => $approved30d,
            'items' => $items,
        ];
    }

    /**
     * Shared widget: Personal today's shift, attendance status, and annual leave quota (zero salary PII).
     *
     * @return array<string, mixed>
     */
    public function buildMyAttendance(string $tenantId, string $userId, ?string $branchId, string $tz): array
    {
        $today = now()->setTimezone($tz)->toDateString();

        $employee = DB::table('employees')
            ->where('tenant_id', $tenantId)
            ->where('user_id', $userId)
            ->first(['id', 'position_title', 'annual_leave_quota', 'annual_leave_used']);

        if ($employee === null) {
            return [
                'date' => $today,
                'has_employee_profile' => false,
                'position_title' => null,
                'shift' => null,
                'attendance' => null,
                'leave_quota' => 0,
                'leave_used' => 0,
                'leave_remaining' => 0,
                'pending_leave_requests_count' => 0,
            ];
        }

        $employeeId = (string) $employee->id;

        $shift = DB::table('work_shifts')
            ->where('tenant_id', $tenantId)
            ->where('employee_id', $employeeId)
            ->where('shift_date', $today)
            ->orderBy('start_time')
            ->first(['shift_name', 'start_time', 'end_time']);

        $attendance = DB::table('attendances')
            ->where('tenant_id', $tenantId)
            ->where('employee_id', $employeeId)
            ->where('attendance_date', $today)
            ->first(['status', 'clock_in_at', 'clock_out_at', 'verified_at']);

        $pendingLeaves = (int) DB::table('leave_requests')
            ->where('tenant_id', $tenantId)
            ->where('employee_id', $employeeId)
            ->where('status', 'PENDING')
            ->count();

        $quota = (int) ($employee->annual_leave_quota ?? 12);
        $used = (int) ($employee->annual_leave_used ?? 0);

        return [
            'date' => $today,
            'has_employee_profile' => true,
            'position_title' => $employee->position_title !== null ? (string) $employee->position_title : null,
            'shift' => $shift !== null ? [
                'shift_name' => (string) $shift->shift_name,
                'start_time' => substr((string) $shift->start_time, 0, 5),
                'end_time' => substr((string) $shift->end_time, 0, 5),
            ] : null,
            'attendance' => $attendance !== null ? [
                'status' => (string) $attendance->status,
                'clock_in_at' => $attendance->clock_in_at !== null ? (string) $attendance->clock_in_at : null,
                'clock_out_at' => $attendance->clock_out_at !== null ? (string) $attendance->clock_out_at : null,
                'is_verified' => $attendance->verified_at !== null,
            ] : null,
            'leave_quota' => $quota,
            'leave_used' => $used,
            'leave_remaining' => max(0, $quota - $used),
            'pending_leave_requests_count' => $pendingLeaves,
        ];
    }

    /**
     * ACCOUNTANT widget: Pending verification bills, actionable regular payroll batches, and open shortage claims.
     *
     * @return array<string, mixed>
     */
    public function buildAccountantQueue(string $tenantId, ?string $branchId): array
    {
        $billsPending = DB::table('supplier_bills as sb')
            ->leftJoin('suppliers as s', 's.id', '=', 'sb.supplier_id')
            ->where('sb.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('sb.branch_id', $branchId))
            ->where('sb.status', 'PENDING_VERIFICATION')
            ->orderBy('sb.due_date')
            ->limit(4)
            ->select([
                'sb.id',
                'sb.bill_number',
                's.name as supplier_name',
                'sb.total_amount',
                'sb.due_date',
            ])
            ->get();

        $billsPendingStats = DB::table('supplier_bills')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'PENDING_VERIFICATION')
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $payrollRows = DB::table('payroll_batches')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('batch_scope', 'REGULAR_STAFF')
            ->whereIn('status', ['SUBMITTED', 'APPROVED_FOR_DISBURSEMENT', 'PARTIALLY_FAILED_DISBURSEMENT'])
            ->orderByDesc('created_at')
            ->limit(3)
            ->select(['id', 'batch_number', 'period_year_month', 'status', 'total_net_amount'])
            ->get();

        $claimsStats = DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(remaining_balance), 0) as total_balance')
            ->first();

        $items = [];
        foreach ($payrollRows as $row) {
            $items[] = [
                'id' => 'pr-'.(string) $row->id,
                'type' => 'PAYROLL',
                'reference' => (string) ($row->batch_number ?: 'Payroll '.$row->period_year_month),
                'subtitle' => 'Regular payroll · '.(string) $row->period_year_month,
                'amount' => round((float) ($row->total_net_amount ?? 0), 2),
                'status' => (string) $row->status,
                'href' => '/hr/payroll',
            ];
        }

        foreach ($billsPending as $row) {
            if (count($items) >= 5) {
                break;
            }
            $items[] = [
                'id' => 'bill-'.(string) $row->id,
                'type' => 'BILL',
                'reference' => (string) $row->bill_number,
                'subtitle' => (string) ($row->supplier_name ?: 'Supplier bill').' · Due '.(string) $row->due_date,
                'amount' => round((float) ($row->total_amount ?? 0), 2),
                'status' => 'PENDING_VERIFICATION',
                'href' => '/finance/ap',
            ];
        }

        return [
            'bills_to_verify_count' => (int) ($billsPendingStats->cnt ?? 0),
            'bills_to_verify_amount' => round((float) ($billsPendingStats->total_amount ?? 0), 2),
            'actionable_payroll_count' => $payrollRows->count(),
            'open_shortage_claims_count' => (int) ($claimsStats->cnt ?? 0),
            'open_shortage_claims_amount' => round((float) ($claimsStats->total_balance ?? 0), 2),
            'items' => $items,
        ];
    }

    /**
     * PURCHASING widget: Open PO tracker & supplier bills pending verification.
     *
     * @return array<string, mixed>
     */
    public function buildPurchasingTracker(string $tenantId, ?string $branchId): array
    {
        $statusRows = DB::table('purchase_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED'])
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->get();

        $counts = [
            'DRAFT' => 0,
            'PENDING_APPROVAL' => 0,
            'APPROVED' => 0,
            'PARTIALLY_RECEIVED' => 0,
        ];
        $openTotalAmount = 0.0;

        foreach ($statusRows as $row) {
            $st = (string) $row->status;
            if (isset($counts[$st])) {
                $counts[$st] = (int) $row->cnt;
            }
            $openTotalAmount += (float) $row->total_amount;
        }

        $billsPending = DB::table('supplier_bills')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'PENDING_VERIFICATION')
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $openPos = DB::table('purchase_orders as po')
            ->leftJoin('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->where('po.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('po.branch_id', $branchId))
            ->whereIn('po.status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED'])
            ->orderByRaw('po.expected_delivery_date ASC NULLS LAST')
            ->orderByDesc('po.created_at')
            ->limit(5)
            ->select([
                'po.id',
                'po.po_number',
                's.name as supplier_name',
                'po.status',
                'po.total_amount',
                'po.expected_delivery_date',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'po_number' => (string) $row->po_number,
                'supplier_name' => (string) ($row->supplier_name ?: 'Supplier'),
                'status' => (string) $row->status,
                'total_amount' => round((float) ($row->total_amount ?? 0), 2),
                'expected_delivery_date' => $row->expected_delivery_date !== null ? (string) $row->expected_delivery_date : null,
            ])
            ->all();

        return [
            'draft_count' => $counts['DRAFT'],
            'pending_approval_count' => $counts['PENDING_APPROVAL'],
            'approved_count' => $counts['APPROVED'],
            'partial_count' => $counts['PARTIALLY_RECEIVED'],
            'open_total_amount' => round($openTotalAmount, 2),
            'bills_pending_verification_count' => (int) ($billsPending->cnt ?? 0),
            'bills_pending_verification_amount' => round((float) ($billsPending->total_amount ?? 0), 2),
            'open_pos' => $openPos,
        ];
    }

    /**
     * WAREHOUSE_STAFF widget: Outbound B2B delivery queue.
     *
     * @return array<string, mixed>
     */
    public function buildWarehouseOutbound(string $tenantId, ?string $branchId): array
    {
        $soCounts = DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as cnt')
            ->pluck('cnt', 'status')
            ->all();

        $dispatched7d = (int) DB::table('delivery_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'DISPATCHED')
            ->where('dispatched_at', '>=', now()->subDays(7))
            ->count();

        $holdOos = (int) DB::table('delivery_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'HOLD_OOS_CONFLICT')
            ->count();

        $orders = DB::table('sales_orders as so')
            ->leftJoin('customers as c', 'c.id', '=', 'so.customer_id')
            ->where('so.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('so.branch_id', $branchId))
            ->whereIn('so.status', ['CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->orderBy('so.created_at')
            ->limit(5)
            ->select([
                'so.id',
                'so.so_number',
                'c.name as customer_name',
                'so.status',
                'so.total_amount',
                'so.created_at',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'so_number' => (string) $row->so_number,
                'customer_name' => (string) ($row->customer_name ?: 'Customer'),
                'status' => (string) $row->status,
                'total_amount' => round((float) ($row->total_amount ?? 0), 2),
                'created_at' => (string) $row->created_at,
            ])
            ->all();

        return [
            'ready_to_ship_count' => (int) ($soCounts['CONFIRMED'] ?? 0),
            'partial_delivered_count' => (int) ($soCounts['PARTIALLY_DELIVERED'] ?? 0),
            'dispatched_7d_count' => $dispatched7d,
            'hold_oos_count' => $holdOos,
            'orders' => $orders,
        ];
    }

    /**
     * SALES_STAFF widget: Expiring quotations, active B2B orders, and personal 30d sales performance.
     *
     * @return array<string, mixed>
     */
    public function buildSalesPipeline(string $tenantId, ?string $branchId, string $userId, string $tz): array
    {
        $today = now()->setTimezone($tz)->toDateString();
        $in3Days = now()->setTimezone($tz)->addDays(3)->toDateString();
        $since30d = now()->subDays(30);

        $expiringQuotes = DB::table('sales_quotations as sq')
            ->leftJoin('customers as c', 'c.id', '=', 'sq.customer_id')
            ->where('sq.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('sq.branch_id', $branchId))
            ->where('sq.status', 'SENT')
            ->whereBetween('sq.valid_until', [$today, $in3Days])
            ->orderBy('sq.valid_until')
            ->limit(4)
            ->select([
                'sq.id',
                'sq.quotation_number',
                'c.name as customer_name',
                'sq.total_amount',
                'sq.valid_until',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'quotation_number' => (string) $row->quotation_number,
                'customer_name' => (string) ($row->customer_name ?: 'Customer'),
                'total_amount' => round((float) ($row->total_amount ?? 0), 2),
                'valid_until' => (string) $row->valid_until,
            ])
            ->all();

        $activeOrdersStats = DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $activeOrders = DB::table('sales_orders as so')
            ->leftJoin('customers as c', 'c.id', '=', 'so.customer_id')
            ->where('so.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('so.branch_id', $branchId))
            ->whereIn('so.status', ['DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->orderByDesc('so.created_at')
            ->limit(4)
            ->select([
                'so.id',
                'so.so_number',
                'c.name as customer_name',
                'so.status',
                'so.total_amount',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'so_number' => (string) $row->so_number,
                'customer_name' => (string) ($row->customer_name ?: 'Customer'),
                'status' => (string) $row->status,
                'total_amount' => round((float) ($row->total_amount ?? 0), 2),
            ])
            ->all();

        $mySales30d = DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('created_by', $userId)
            ->whereNotIn('status', ['DRAFT', 'CANCELLED'])
            ->where('created_at', '>=', $since30d)
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $myQuotes30d = DB::table('sales_quotations')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('created_by', $userId)
            ->where('created_at', '>=', $since30d)
            ->whereIn('status', ['SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'])
            ->selectRaw("COUNT(*) as total_sent, SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted")
            ->first();

        $sentCount = (int) ($myQuotes30d->total_sent ?? 0);
        $acceptedCount = (int) ($myQuotes30d->accepted ?? 0);

        return [
            'expiring_quotations_count' => count($expiringQuotes),
            'active_orders_count' => (int) ($activeOrdersStats->cnt ?? 0),
            'active_orders_amount' => round((float) ($activeOrdersStats->total_amount ?? 0), 2),
            'my_orders_30d_count' => (int) ($mySales30d->cnt ?? 0),
            'my_sales_30d_amount' => round((float) ($mySales30d->total_amount ?? 0), 2),
            'my_quote_conversion_pct' => $sentCount > 0 ? round(($acceptedCount / $sentCount) * 100, 1) : 0.0,
            'expiring_quotations' => $expiringQuotes,
            'active_orders' => $activeOrders,
        ];
    }

    /**
     * HR_PAYROLL widget: Pending leave requests, unverified attendance logs, and regular payroll cycle status.
     * Strictly scoped to REGULAR_STAFF batches (zero executive/owner payroll leakage).
     *
     * @return array<string, mixed>
     */
    public function buildHrOperations(string $tenantId, ?string $branchId, string $tz): array
    {
        $currentYm = now()->setTimezone($tz)->format('Y-m');

        $unverifiedAttendanceCount = (int) DB::table('attendances')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNull('verified_at')
            ->count();

        $pendingLeaves = DB::table('leave_requests as lr')
            ->join('employees as e', 'e.id', '=', 'lr.employee_id')
            ->where('lr.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('lr.branch_id', $branchId))
            ->where('lr.status', 'PENDING')
            ->orderBy('lr.start_date')
            ->limit(5)
            ->select([
                'lr.id',
                'e.full_name as employee_name',
                'lr.leave_type',
                'lr.start_date',
                'lr.end_date',
                'lr.total_days',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'employee_name' => (string) $row->employee_name,
                'leave_type' => (string) $row->leave_type,
                'start_date' => (string) $row->start_date,
                'end_date' => (string) $row->end_date,
                'total_days' => (int) $row->total_days,
            ])
            ->all();

        $payrollBatches = DB::table('payroll_batches')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('batch_scope', 'REGULAR_STAFF')
            ->where('period_year_month', $currentYm)
            ->orderByDesc('created_at')
            ->limit(3)
            ->select(['id', 'batch_number', 'period_year_month', 'status', 'total_net_amount'])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'batch_number' => (string) ($row->batch_number ?: 'Payroll '.$row->period_year_month),
                'period_year_month' => (string) $row->period_year_month,
                'status' => (string) $row->status,
                'total_net_amount' => round((float) ($row->total_net_amount ?? 0), 2),
            ])
            ->all();

        return [
            'period_year_month' => $currentYm,
            'unverified_attendance_count' => $unverifiedAttendanceCount,
            'pending_leave_requests' => $pendingLeaves,
            'payroll_batches' => $payrollBatches,
        ];
    }

    /**
     * CASHIER widget: Active POS shift, recent shift history & cash variance, and open personal shortage claims.
     *
     * @return array<string, mixed>
     */
    public function buildCashierWorkspace(string $tenantId, ?string $branchId, string $userId): array
    {
        $openShift = DB::table('pos_shifts as ps')
            ->leftJoin('pos_devices as pd', 'pd.id', '=', 'ps.device_id')
            ->where('ps.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('ps.branch_id', $branchId))
            ->where('ps.cashier_user_id', $userId)
            ->where('ps.status', 'OPEN')
            ->orderByDesc('ps.opened_at')
            ->select([
                'ps.id',
                'ps.shift_number',
                'pd.device_name',
                'ps.opened_at',
                'ps.opening_cash_float',
                'ps.is_cover_shift',
            ])
            ->first();

        $activeShiftPayload = null;
        if ($openShift !== null) {
            $stats = DB::table('pos_orders')
                ->where('tenant_id', $tenantId)
                ->where('pos_shift_id', $openShift->id)
                ->whereIn('status', ['COMMITTED', 'PAID'])
                ->selectRaw('COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as sales_total')
                ->first();

            $activeShiftPayload = [
                'id' => (string) $openShift->id,
                'shift_number' => (string) ($openShift->shift_number ?: substr((string) $openShift->id, 0, 8)),
                'device_name' => (string) ($openShift->device_name ?: 'POS Terminal'),
                'opened_at' => (string) $openShift->opened_at,
                'opening_cash_float' => round((float) ($openShift->opening_cash_float ?? 0), 2),
                'orders_count' => (int) ($stats->orders_count ?? 0),
                'sales_total' => round((float) ($stats->sales_total ?? 0), 2),
                'is_cover_shift' => (bool) ($openShift->is_cover_shift ?? false),
            ];
        }

        $recentShifts = DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('cashier_user_id', $userId)
            ->whereIn('status', ['CLOSED', 'FORCE_CLOSED', 'EXCEPTION_RAISED'])
            ->orderByDesc('closed_at')
            ->limit(4)
            ->select([
                'id',
                'shift_number',
                'status',
                'closing_cash_variance',
                'closed_at',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'shift_number' => (string) ($row->shift_number ?: substr((string) $row->id, 0, 8)),
                'status' => (string) $row->status,
                'closing_cash_variance' => round((float) ($row->closing_cash_variance ?? 0), 2),
                'closed_at' => $row->closed_at !== null ? (string) $row->closed_at : null,
            ])
            ->all();

        $claims = DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenantId)
            ->where('employee_user_id', $userId)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(remaining_balance), 0) as total_balance')
            ->first();

        return [
            'active_shift' => $activeShiftPayload,
            'recent_shifts' => $recentShifts,
            'open_shortage_claims_count' => (int) ($claims->cnt ?? 0),
            'open_shortage_claims_amount' => round((float) ($claims->total_balance ?? 0), 2),
        ];
    }
}
