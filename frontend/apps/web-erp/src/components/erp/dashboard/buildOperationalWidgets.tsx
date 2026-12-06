import type { DashboardSummaryDto } from "@japra/api-contract";
import type { DashboardWidgetCategory, DashboardWidgetDefinition } from "./customizer/types";
import { AccountantQueueCard } from "./widgets/AccountantQueueCard";
import { BranchInboundQueueCard } from "./widgets/BranchInboundQueueCard";
import { BranchTodayAttendanceCard } from "./widgets/BranchTodayAttendanceCard";
import { CashierWorkspaceCard } from "./widgets/CashierWorkspaceCard";
import { ExecutiveArApAgingCard } from "./widgets/ExecutiveArApAgingCard";
import { ExecutiveClosingReadinessCard } from "./widgets/ExecutiveClosingReadinessCard";
import { HrOperationsCard } from "./widgets/HrOperationsCard";
import { LowStockAlertsCard } from "./widgets/LowStockAlertsCard";
import { OperationalTaskCounterCard } from "./widgets/OperationalTaskCounterCard";
import { PurchasingTrackerCard } from "./widgets/PurchasingTrackerCard";
import { SalesPipelineCard } from "./widgets/SalesPipelineCard";
import { StaffMyAttendanceCard } from "./widgets/StaffMyAttendanceCard";
import { ProjectsOverviewCard } from "./widgets/ProjectsOverviewCard";
import { StaffMySubmissionsCard } from "./widgets/StaffMySubmissionsCard";
import { WarehouseOutboundCard } from "./widgets/WarehouseOutboundCard";

type OperationalSummary = Exclude<
  DashboardSummaryDto,
  { view_mode: "EXECUTIVE_TA" } | { view_mode: "BRANCH_MANAGER" }
>;

const MODULE_CATEGORY: Readonly<Record<string, DashboardWidgetCategory>> = {
  PURCHASING: "Inventory & Purchasing",
  INVENTORY: "Inventory & Purchasing",
  SALES: "KPI & Sales",
  FINANCE: "Finance",
  HR_PAYROLL: "People & Controls",
  POS: "Operations",
  APPROVALS: "People & Controls",
  PROJECTS: "Operations",
};

export function buildOperationalWidgets(
  summary: OperationalSummary,
): DashboardWidgetDefinition[] {
  const isPurchasingOnly =
    summary.roles.includes("PURCHASING") && !summary.roles.includes("WAREHOUSE_STAFF");

  const counterWidgets: DashboardWidgetDefinition[] = summary.tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: `Live ${task.module.replace("_", " ").toLowerCase()} action counter`,
    category: MODULE_CATEGORY[task.module.toUpperCase()] ?? "Operations",
    defaultColSpan: 3,
    minColSpan: 3,
    maxColSpan: 12,
    available: true,
    render: () => <OperationalTaskCounterCard task={task} />,
  }));

  return [
    ...counterWidgets,
    {
      id: "cashier_workspace",
      title: "Cashier Workspace",
      description: "Active POS shift & recent shift variance",
      category: "Operations",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.cashier_workspace),
      render: () =>
        summary.cashier_workspace ? (
          <CashierWorkspaceCard workspace={summary.cashier_workspace} />
        ) : null,
    },
    {
      id: "ar_ap_aging",
      title: "AR / AP Aging",
      description: "Receivable and payable aging buckets",
      category: "Finance",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.ar_ap_aging),
      render: () =>
        summary.ar_ap_aging ? <ExecutiveArApAgingCard aging={summary.ar_ap_aging} /> : null,
    },
    {
      id: "closing_readiness",
      title: "Closing Readiness",
      description: "Period-end closing checklist",
      category: "Finance",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.closing_readiness),
      render: () =>
        summary.closing_readiness ? (
          <ExecutiveClosingReadinessCard readiness={summary.closing_readiness} />
        ) : null,
    },
    {
      id: "accountant_queue",
      title: "Accountant Queue",
      description: "Pending journals, bills, and reconciliations",
      category: "Finance",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.accountant_queue),
      render: () =>
        summary.accountant_queue ? (
          <AccountantQueueCard queue={summary.accountant_queue} />
        ) : null,
    },
    {
      id: "purchasing_tracker",
      title: "Purchasing Tracker",
      description: "Open purchase orders and supplier deliveries",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.purchasing_tracker),
      render: () =>
        summary.purchasing_tracker ? (
          <PurchasingTrackerCard tracker={summary.purchasing_tracker} />
        ) : null,
    },
    {
      id: "inbound_queue",
      title: "Inbound Queue",
      description: "Incoming goods receipts and transfers",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.inbound_queue),
      render: () =>
        summary.inbound_queue ? <BranchInboundQueueCard queue={summary.inbound_queue} /> : null,
    },
    {
      id: "warehouse_outbound",
      title: "Warehouse Outbound",
      description: "Pending delivery orders and picking queue",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.warehouse_outbound),
      render: () =>
        summary.warehouse_outbound ? (
          <WarehouseOutboundCard outbound={summary.warehouse_outbound} />
        ) : null,
    },
    {
      id: "critical_stock",
      title: "Critical Stock Alerts",
      description: "SKUs needing immediate restock",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.critical_stock_items),
      render: () =>
        summary.critical_stock_items ? (
          <LowStockAlertsCard
            items={summary.critical_stock_items}
            headerHref={isPurchasingOnly ? "/purchasing/orders" : "/inventory/products"}
            itemHref={isPurchasingOnly ? "/purchasing/orders" : "/inventory/products"}
          />
        ) : null,
    },
    {
      id: "sales_pipeline",
      title: "Sales Pipeline",
      description: "Expiring quotations and active sales orders",
      category: "KPI & Sales",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.sales_pipeline),
      render: () =>
        summary.sales_pipeline ? <SalesPipelineCard pipeline={summary.sales_pipeline} /> : null,
    },
    {
      id: "today_attendance",
      title: "Today's Attendance",
      description: "Branch attendance summary",
      category: "People & Controls",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.today_attendance),
      render: () =>
        summary.today_attendance ? (
          <BranchTodayAttendanceCard attendance={summary.today_attendance} />
        ) : null,
    },
    {
      id: "hr_operations",
      title: "HR Operations",
      description: "Pending leave requests and payroll runs",
      category: "People & Controls",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.hr_operations),
      render: () =>
        summary.hr_operations ? <HrOperationsCard hr={summary.hr_operations} /> : null,
    },
    {
      id: "my_submissions",
      title: "My Submissions",
      description: "Your active approval requests",
      category: "People & Controls",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.my_submissions),
      render: () =>
        summary.my_submissions ? (
          <StaffMySubmissionsCard submissions={summary.my_submissions} />
        ) : null,
    },
    {
      id: "my_attendance",
      title: "My Attendance",
      description: "Your personal clock-in & shift status",
      category: "People & Controls",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.my_attendance),
      render: () =>
        summary.my_attendance ? (
          <StaffMyAttendanceCard attendance={summary.my_attendance} />
        ) : null,
    },
    {
      id: "projects_summary",
      title: "Projects & Timesheets",
      description: "Active projects, milestones & timesheet queue",
      category: "Operations",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.projects_summary),
      render: () =>
        summary.projects_summary ? (
          <ProjectsOverviewCard summary={summary.projects_summary} />
        ) : null,
    },
  ];
}
