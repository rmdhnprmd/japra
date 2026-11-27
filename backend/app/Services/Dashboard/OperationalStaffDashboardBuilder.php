<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Support\Facades\DB;

/**
 * Builds the Operational Staff role-specific task dashboard summary.
 */
final class OperationalStaffDashboardBuilder
{
    public function __construct(
        private readonly TenantContext $tenantContext,
    ) {}

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    public function build(Tenant $tenant, User $actor, array $realtimeApprovals): array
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
                'href' => '/purchasing/orders',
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
                'href' => '/inventory/transfers',
            ];

            $outboundConfirmedDo = (int) DB::table('sales_orders')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED'])
                ->count();
            $tasks[] = [
                'module' => 'INVENTORY',
                'title' => 'Confirmed SOs Ready for Delivery Order',
                'count' => $outboundConfirmedDo,
                'href' => '/inventory/movements?tab=delivery-orders',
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
                'href' => '/sales/quotations',
            ];

            $openSo = (int) DB::table('sales_orders')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PARTIALLY_DELIVERED'])
                ->count();
            $tasks[] = [
                'module' => 'SALES',
                'title' => 'Active B2B Sales Orders',
                'count' => $openSo,
                'href' => '/sales/orders',
            ];
        }

        if (in_array('ACCOUNTANT', $roles, true)) {
            $apDueSoon = (int) DB::table('supplier_bills')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where(static function ($q): void {
                    $q->where('status', 'PENDING_VERIFICATION')
                        ->orWhere(static function ($dueQ): void {
                            $dueQ->whereIn('status', ['APPROVED', 'PARTIALLY_PAID'])
                                ->where('due_date', '<=', now()->addDays(7)->toDateString());
                        });
                })
                ->count();
            $tasks[] = [
                'module' => 'FINANCE',
                'title' => 'Supplier Bills to Verify / Due <= 7 Days',
                'count' => $apDueSoon,
                'href' => '/finance/ap',
            ];

            $openArInvoices = (int) DB::table('sales_invoices')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
                ->count();
            $tasks[] = [
                'module' => 'SALES',
                'title' => 'Open B2B AR Invoices to Verify',
                'count' => $openArInvoices,
                'href' => '/sales/invoices',
            ];

            $draftRecs = (int) DB::table('bank_reconciliations')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where('status', 'DRAFT')
                ->count();
            $tasks[] = [
                'module' => 'FINANCE',
                'title' => 'Draft Bank Reconciliations',
                'count' => $draftRecs,
                'href' => '/finance/cash-bank',
            ];

            $openClaims = (int) DB::table('employee_shortage_claims')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
                ->count();
            $tasks[] = [
                'module' => 'FINANCE',
                'title' => 'Open Cashier Shortage Claims',
                'count' => $openClaims,
                'href' => '/finance/periods',
            ];

            $payrollActionable = (int) DB::table('payroll_batches')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where('batch_scope', 'REGULAR_STAFF')
                ->whereIn('status', ['SUBMITTED', 'APPROVED_FOR_DISBURSEMENT', 'PARTIALLY_FAILED_DISBURSEMENT'])
                ->count();
            $tasks[] = [
                'module' => 'HR_PAYROLL',
                'title' => 'Regular Staff Payroll Verify / Disburse',
                'count' => $payrollActionable,
                'href' => '/hr/payroll',
            ];
        }

        if (in_array('HR_PAYROLL', $roles, true)) {
            $pendingLeaves = (int) DB::table('leave_requests')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where('status', 'PENDING')
                ->count();
            $tasks[] = [
                'module' => 'HR_PAYROLL',
                'title' => 'Pending Staff Leave Requests',
                'count' => $pendingLeaves,
                'href' => '/hr/leave',
            ];

            $pendingAttendances = (int) DB::table('attendances')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->whereNull('verified_at')
                ->count();
            $tasks[] = [
                'module' => 'HR_PAYROLL',
                'title' => 'Unverified Attendance Logs',
                'count' => $pendingAttendances,
                'href' => '/hr/attendance',
            ];

            $draftPayrolls = (int) DB::table('payroll_batches')
                ->where('tenant_id', $tenant->id)
                ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
                ->where('batch_scope', 'REGULAR_STAFF')
                ->whereIn('status', ['DRAFT', 'REJECTED'])
                ->count();
            $tasks[] = [
                'module' => 'HR_PAYROLL',
                'title' => 'Draft Regular Payroll Batches',
                'count' => $draftPayrolls,
                'href' => '/hr/payroll',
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
}

