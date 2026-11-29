export interface DashboardSalesTrendPointDto {
  date: string;
  label: string;
  b2b_sales: number;
  pos_sales: number;
  total_sales: number;
  orders_count: number;
}

export interface ExecutiveTaDashboardDto {
  view_mode: "EXECUTIVE_TA";
  analytics_connection: string;
  generated_at: string;
  kpis: {
    consolidated_sales_30d_gross: number;
    consolidated_sales_30d_net: number;
    escalation_queue_count: number;
    escalation_overdue_count: number;
    total_cash_bank_balance: number;
    active_sod_warnings_count: number;
    single_owner_overrides_7d: number;
    overdue_branches_count: number;
    open_ap_balance?: number;
    open_ar_balance?: number;
    open_shortage_claims_count?: number;
    active_employees_count?: number;
    pending_payroll_batches_count?: number;
    awaiting_auditor_oversight_count?: number;
  };
  cash_by_branch: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    total_balance: number;
  }>;
  sod_warnings: Array<{
    type: string;
    user_name: string;
    branch_name: string | null;
    summary: string;
  }>;
  top_branches: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    revenue_30d: number;
  }>;
  sla_compliance_matrix: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    total_items: number;
    overdue_items: number;
    on_time_approved: number;
    sla_compliance_pct: number;
  }>;
  sales_trend_14d?: DashboardSalesTrendPointDto[];
  escalation_telemetry: {
    threshold_per_day: number;
    daily_counts_last_3_business_days: Array<{ date: string; count: number }>;
    show_high_escalation_banner: boolean;
    recommendation: string | null;
  };
}

export interface BranchManagerDashboardDto {
  view_mode: "BRANCH_MANAGER";
  payroll_data_excluded: true;
  analytics_connection: string;
  generated_at: string;
  branch: {
    id: string;
    code: string;
    name: string;
    timezone: string;
  };
  kpis: {
    today_sales_gross: number;
    branch_pending_approvals: number;
    critical_stock_count: number;
    last_shift_cash_variance: number | null;
    last_shift_closed_at: string | null;
    pending_sales_orders: number;
    pos_failed_sync_count: number;
    open_ap_balance?: number;
    open_ar_balance?: number;
    open_shortage_claims_count?: number;
    active_staff_count?: number;
    pending_leave_requests_count?: number;
  };
  critical_stock_items: Array<{
    product_id: string;
    sku: string;
    name: string;
    on_hand_qty: number;
    min_reorder_level: number;
  }>;
  sales_trend_14d?: DashboardSalesTrendPointDto[];
}

export interface OperationalStaffDashboardDto {
  view_mode: "OPERATIONAL_STAFF";
  analytics_connection: string;
  generated_at: string;
  roles: string[];
  kpis: {
    my_active_submissions: number;
  };
  tasks: Array<{
    module: string;
    title: string;
    count: number;
    href: string;
  }>;
}

export type DashboardSummaryDto =
  | ExecutiveTaDashboardDto
  | BranchManagerDashboardDto
  | OperationalStaffDashboardDto;
