<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantContext;

/**
 * Builds the Operational Staff role-specific task & composable bento dashboard summary.
 */
final class OperationalStaffDashboardBuilder
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly ExecutiveFinanceInsightsAggregator $financeInsightsAggregator,
        private readonly BranchOperationsAggregator $branchOperationsAggregator,
        private readonly OperationalWidgetsAggregator $operationalWidgetsAggregator,
        private readonly OperationalTaskCountersAggregator $taskCountersAggregator,
        private readonly ProjectDashboardAggregator $projectDashboardAggregator,
    ) {}

    /**
     * @param  array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}  $realtimeApprovals
     * @return array<string, mixed>
     */
    public function build(Tenant $tenant, User $actor, array $realtimeApprovals): array
    {
        $roles = $actor->roleCodes();
        $branchId = $actor->branch_id;
        $tz = $this->resolveTimezone($tenant, $branchId);

        $tasks = $this->taskCountersAggregator->build(
            tenantId: $tenant->id,
            actorId: $actor->id,
            branchId: $branchId,
            roles: $roles,
            timezone: $tz,
            myActiveSubmissions: $realtimeApprovals['my_submissions'],
        );

        $payload = [
            'view_mode' => 'OPERATIONAL_STAFF',
            'analytics_connection' => $this->tenantContext->connectionName() ?? 'pgsql_read',
            'generated_at' => now()->toIso8601String(),
            'roles' => $roles,
            'kpis' => [
                'my_active_submissions' => $realtimeApprovals['my_submissions'],
            ],
            'tasks' => $tasks,
            'my_submissions' => $this->operationalWidgetsAggregator->buildMySubmissions($tenant->id, $actor->id),
            'my_attendance' => $this->operationalWidgetsAggregator->buildMyAttendance($tenant->id, $actor->id, $branchId, $tz),
        ];

        return $this->appendRoleWidgets($payload, $tenant->id, $actor->id, $branchId, $roles, $tz);
    }

    private function resolveTimezone(Tenant $tenant, ?string $branchId): string
    {
        $tz = $tenant->default_timezone ?: 'Asia/Jakarta';
        if ($branchId === null) {
            return $tz;
        }

        $branchTz = Branch::query()
            ->where('tenant_id', $tenant->id)
            ->where('id', $branchId)
            ->value('timezone');

        return is_string($branchTz) && $branchTz !== '' ? $branchTz : $tz;
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  list<string>  $roles
     * @return array<string, mixed>
     */
    private function appendRoleWidgets(
        array $payload,
        string $tenantId,
        string $actorId,
        ?string $branchId,
        array $roles,
        string $tz,
    ): array {
        $isAccountant = in_array('ACCOUNTANT', $roles, true);
        $isPurchasing = in_array('PURCHASING', $roles, true);
        $isWarehouse = in_array('WAREHOUSE_STAFF', $roles, true);
        $isSales = in_array('SALES_STAFF', $roles, true);
        $isHrPayroll = in_array('HR_PAYROLL', $roles, true);
        $isCashier = in_array('CASHIER', $roles, true);
        $isProjectStaff = in_array('PROJECT_STAFF', $roles, true);

        if ($isAccountant) {
            $payload['ar_ap_aging'] = $this->financeInsightsAggregator->buildArApAging($tenantId, $branchId, $tz);
            $payload['closing_readiness'] = $this->financeInsightsAggregator->buildClosingReadiness($tenantId, $branchId, $tz);
            $payload['accountant_queue'] = $this->operationalWidgetsAggregator->buildAccountantQueue($tenantId, $branchId);
        }

        if ($isPurchasing) {
            $payload['purchasing_tracker'] = $this->operationalWidgetsAggregator->buildPurchasingTracker($tenantId, $branchId);
        }

        if ($isPurchasing || $isWarehouse) {
            $payload['critical_stock_items'] = $this->branchOperationsAggregator->buildCriticalStockItems($tenantId, $branchId, 10);
        }

        if ($isWarehouse) {
            $payload['inbound_queue'] = $this->branchOperationsAggregator->buildInboundQueue($tenantId, $branchId);
            $payload['warehouse_outbound'] = $this->operationalWidgetsAggregator->buildWarehouseOutbound($tenantId, $branchId);
        }

        if ($isSales) {
            $payload['sales_pipeline'] = $this->operationalWidgetsAggregator->buildSalesPipeline($tenantId, $branchId, $actorId, $tz);
        }

        if ($isHrPayroll) {
            $payload['today_attendance'] = $this->branchOperationsAggregator->buildTodayAttendance($tenantId, $branchId, $tz);
            $payload['hr_operations'] = $this->operationalWidgetsAggregator->buildHrOperations($tenantId, $branchId, $tz);
        }

        if ($isCashier) {
            $payload['cashier_workspace'] = $this->operationalWidgetsAggregator->buildCashierWorkspace($tenantId, $branchId, $actorId);
        }

        if ($isProjectStaff) {
            $payload['projects_summary'] = $this->projectDashboardAggregator->build($tenantId, $branchId, $actorId, $tz);
        }

        return $payload;
    }
}
