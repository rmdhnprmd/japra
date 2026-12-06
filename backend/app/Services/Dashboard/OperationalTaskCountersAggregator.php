<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Builds role-scoped operational action counter widgets for OPERATIONAL_STAFF users.
 *
 * Each counter has a stable widget ID registered in {@see COUNTER_WIDGET_IDS} so
 * DashboardWidgetCatalog and the frontend bento grid stay strictly in sync.
 */
final class OperationalTaskCountersAggregator
{
    /**
     * Authoritative ordered list of individual operational action counter widget IDs.
     *
     * @var list<string>
     */
    public const COUNTER_WIDGET_IDS = [
        'counter_open_po',
        'counter_transfers_in_transit',
        'counter_sales_ready_to_ship',
        'counter_expiring_quotations',
        'counter_active_sales_orders',
        'counter_ap_bills_due',
        'counter_open_ar_invoices',
        'counter_draft_bank_recs',
        'counter_shortage_claims',
        'counter_payroll_to_verify',
        'counter_pending_leaves',
        'counter_unverified_attendance',
        'counter_draft_payrolls',
        'counter_active_pos_shift',
        'counter_active_projects',
        'counter_pending_timesheets',
        'counter_my_submissions',
    ];

    /**
     * @param  list<string>  $roles
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    public function build(
        string $tenantId,
        string $actorId,
        ?string $branchId,
        array $roles,
        string $timezone,
        int $myActiveSubmissions,
    ): array {
        $counters = [];

        if (in_array('PURCHASING', $roles, true)) {
            $counters = array_merge($counters, $this->forPurchasing($tenantId, $branchId));
        }

        if (in_array('WAREHOUSE_STAFF', $roles, true)) {
            $counters = array_merge($counters, $this->forWarehouse($tenantId, $branchId));
        }

        if (in_array('SALES_STAFF', $roles, true)) {
            $counters = array_merge($counters, $this->forSales($tenantId, $branchId, $timezone));
        }

        if (in_array('ACCOUNTANT', $roles, true)) {
            $counters = array_merge($counters, $this->forAccountant($tenantId, $branchId, $timezone));
        }

        if (in_array('HR_PAYROLL', $roles, true)) {
            $counters = array_merge($counters, $this->forHrPayroll($tenantId, $branchId));
        }

        if (in_array('CASHIER', $roles, true)) {
            $counters = array_merge($counters, $this->forCashier($tenantId, $branchId, $actorId));
        }

        if (in_array('PROJECT_STAFF', $roles, true)) {
            $counters = array_merge($counters, $this->forProjectStaff($tenantId, $branchId, $actorId));
        }

        $counters[] = $this->counter(
            id: 'counter_my_submissions',
            module: 'APPROVALS',
            title: 'My Active Submissions',
            count: $myActiveSubmissions,
            href: '/approvals',
        );

        return $counters;
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forPurchasing(string $tenantId, ?string $branchId): array
    {
        $openPo = (int) DB::table('purchase_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DRAFT', 'APPROVED', 'PARTIALLY_RECEIVED'])
            ->count();

        return [
            $this->counter(
                id: 'counter_open_po',
                module: 'PURCHASING',
                title: 'Open Purchase Orders',
                count: $openPo,
                href: '/purchasing/orders',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forWarehouse(string $tenantId, ?string $branchId): array
    {
        $inTransit = (int) DB::table('branch_transfers')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('destination_branch_id', $branchId))
            ->where('status', 'IN_TRANSIT')
            ->count();

        $outboundConfirmedDo = (int) DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->count();

        return [
            $this->counter(
                id: 'counter_transfers_in_transit',
                module: 'INVENTORY',
                title: 'Transfers in Transit',
                count: $inTransit,
                href: '/inventory/transfers',
            ),
            $this->counter(
                id: 'counter_sales_ready_to_ship',
                module: 'INVENTORY',
                title: 'Sales Orders Ready to Ship',
                count: $outboundConfirmedDo,
                href: '/inventory/movements?tab=delivery-orders',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forSales(string $tenantId, ?string $branchId, string $timezone): array
    {
        $todayLocal = now()->setTimezone($timezone)->toDateString();
        $in3DaysLocal = now()->setTimezone($timezone)->addDays(3)->toDateString();

        $expiringQuotes = (int) DB::table('sales_quotations')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'SENT')
            ->whereBetween('valid_until', [$todayLocal, $in3DaysLocal])
            ->count();

        $openSo = (int) DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PARTIALLY_DELIVERED'])
            ->count();

        return [
            $this->counter(
                id: 'counter_expiring_quotations',
                module: 'SALES',
                title: 'Quotations Expiring in 3 Days',
                count: $expiringQuotes,
                href: '/sales/quotations',
            ),
            $this->counter(
                id: 'counter_active_sales_orders',
                module: 'SALES',
                title: 'Active B2B Sales Orders',
                count: $openSo,
                href: '/sales/orders',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forAccountant(string $tenantId, ?string $branchId, string $timezone): array
    {
        $in7DaysLocal = now()->setTimezone($timezone)->addDays(7)->toDateString();

        $apDueSoon = (int) DB::table('supplier_bills')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where(static function ($q) use ($in7DaysLocal): void {
                $q->where('status', 'PENDING_VERIFICATION')
                    ->orWhere(static function ($dueQ) use ($in7DaysLocal): void {
                        $dueQ->whereIn('status', ['APPROVED', 'PARTIALLY_PAID'])
                            ->where('due_date', '<=', $in7DaysLocal);
                    });
            })
            ->count();

        $openArInvoices = (int) DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->count();

        $draftRecs = (int) DB::table('bank_reconciliations')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'DRAFT')
            ->count();

        $openClaims = (int) DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->count();

        $payrollActionable = (int) DB::table('payroll_batches')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('batch_scope', 'REGULAR_STAFF')
            ->whereIn('status', ['SUBMITTED', 'APPROVED_FOR_DISBURSEMENT', 'PARTIALLY_FAILED_DISBURSEMENT'])
            ->count();

        return [
            $this->counter(
                id: 'counter_ap_bills_due',
                module: 'FINANCE',
                title: 'Bills to Verify or Due in 7 Days',
                count: $apDueSoon,
                href: '/finance/ap',
            ),
            $this->counter(
                id: 'counter_open_ar_invoices',
                module: 'SALES',
                title: 'Open AR Invoices to Verify',
                count: $openArInvoices,
                href: '/sales/invoices',
            ),
            $this->counter(
                id: 'counter_draft_bank_recs',
                module: 'FINANCE',
                title: 'Draft Bank Reconciliations',
                count: $draftRecs,
                href: '/finance/cash-bank',
            ),
            $this->counter(
                id: 'counter_shortage_claims',
                module: 'FINANCE',
                title: 'Open Cashier Shortage Claims',
                count: $openClaims,
                href: '/finance/periods',
            ),
            $this->counter(
                id: 'counter_payroll_to_verify',
                module: 'HR_PAYROLL',
                title: 'Payroll Batches to Verify or Pay',
                count: $payrollActionable,
                href: '/hr/payroll',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forHrPayroll(string $tenantId, ?string $branchId): array
    {
        $pendingLeaves = (int) DB::table('leave_requests')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'PENDING')
            ->count();

        $pendingAttendances = (int) DB::table('attendances')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNull('verified_at')
            ->count();

        $draftPayrolls = (int) DB::table('payroll_batches')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('batch_scope', 'REGULAR_STAFF')
            ->whereIn('status', ['DRAFT', 'REJECTED'])
            ->count();

        return [
            $this->counter(
                id: 'counter_pending_leaves',
                module: 'HR_PAYROLL',
                title: 'Pending Staff Leave Requests',
                count: $pendingLeaves,
                href: '/hr/leave',
            ),
            $this->counter(
                id: 'counter_unverified_attendance',
                module: 'HR_PAYROLL',
                title: 'Unverified Attendance Logs',
                count: $pendingAttendances,
                href: '/hr/attendance',
            ),
            $this->counter(
                id: 'counter_draft_payrolls',
                module: 'HR_PAYROLL',
                title: 'Draft Regular Payroll Batches',
                count: $draftPayrolls,
                href: '/hr/payroll',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forCashier(string $tenantId, ?string $branchId, string $actorId): array
    {
        $myOpenShifts = (int) DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('cashier_user_id', $actorId)
            ->where('status', 'OPEN')
            ->count();

        return [
            $this->counter(
                id: 'counter_active_pos_shift',
                module: 'POS',
                title: 'Active POS Shift',
                count: $myOpenShifts,
                href: '/pos',
            ),
        ];
    }

    /**
     * @return list<array{id: string, module: string, title: string, count: int, href: string}>
     */
    private function forProjectStaff(string $tenantId, ?string $branchId, string $actorId): array
    {
        $activeProjects = (int) DB::table('projects')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['PROJECT_ACTIVE', 'TIMESHEET_SUBMITTED', 'MILESTONE_BILLED'])
            ->count();

        $pendingTimesheets = (int) DB::table('project_timesheets')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('user_id', $actorId)
            ->whereIn('status', ['DRAFT', 'SUBMITTED', 'REJECTED'])
            ->count();

        return [
            $this->counter(
                id: 'counter_active_projects',
                module: 'PROJECTS',
                title: 'Active Projects',
                count: $activeProjects,
                href: '/projects',
            ),
            $this->counter(
                id: 'counter_pending_timesheets',
                module: 'PROJECTS',
                title: 'Open & Submitted Timesheets',
                count: $pendingTimesheets,
                href: '/projects/timesheets',
            ),
        ];
    }

    /**
     * @return array{id: string, module: string, title: string, count: int, href: string}
     */
    private function counter(string $id, string $module, string $title, int $count, string $href): array
    {
        return [
            'id' => $id,
            'module' => $module,
            'title' => $title,
            'count' => $count,
            'href' => $href,
        ];
    }
}
