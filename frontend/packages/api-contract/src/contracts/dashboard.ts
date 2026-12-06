export interface DashboardSalesTrendPointDto {
  date: string;
  label: string;
  b2b_sales: number;
  pos_sales: number;
  total_sales: number;
  orders_count: number;
}

export interface DashboardKpiRadarAxisDto {
  key: string;
  label: string;
  value_pct: number;
  target_pct: number;
  gap_count: number;
  action_label: string;
  action_href: string;
}

export interface DashboardKpiRadarDto {
  subtitle: string;
  header_href: string;
  below_target_count: number;
  priority_action: {
    label: string;
    href: string;
  } | null;
  axes: DashboardKpiRadarAxisDto[];
}

export interface DashboardTrafficHeatmapCellDto {
  day_index: number;
  hour: number;
  count: number;
  revenue: number;
}

export interface DashboardTrafficHeatmapPeakDto {
  day_index: number;
  day_label: string;
  hour: number;
  hour_range: string;
  count: number;
  revenue: number;
}

export interface DashboardTrafficHeatmapDto {
  timezone: string;
  window_weeks: number;
  start_hour: number;
  end_hour: number;
  total_transactions: number;
  max_cell_count: number;
  peak: DashboardTrafficHeatmapPeakDto | null;
  cells: DashboardTrafficHeatmapCellDto[];
}

export type DashboardMonthlyTargetStatus =
  | "UNSET"
  | "ACHIEVED"
  | "ON_TRACK"
  | "AT_RISK"
  | "BEHIND";

export interface DashboardMonthlyTargetBranchDto {
  branch_id: string;
  branch_code: string;
  branch_name: string;
  target_amount: number;
  achieved_amount: number;
  pos_amount: number;
  b2b_amount: number;
  achievement_pct: number;
}

export interface DashboardMonthlyTargetDto {
  year_month: string;
  month_label: string;
  timezone: string;
  days_in_month: number;
  days_elapsed: number;
  days_remaining: number;
  expected_pace_pct: number;
  has_target: boolean;
  can_edit: boolean;
  target_amount: number;
  achieved_amount: number;
  pos_achieved_amount: number;
  b2b_achieved_amount: number;
  remaining_amount: number;
  achievement_pct: number;
  projected_amount: number;
  projected_pct: number;
  status: DashboardMonthlyTargetStatus;
  branches: DashboardMonthlyTargetBranchDto[];
}

export interface DashboardPaymentMethodItemDto {
  key: string;
  label: string;
  amount: number;
  orders_count: number;
  share_pct: number;
}

export interface DashboardPaymentMethodMixDto {
  window_days: number;
  total_amount: number;
  total_orders: number;
  methods: DashboardPaymentMethodItemDto[];
}

export interface DashboardArApAgingBucketDto {
  key: string;
  label: string;
  ar_amount: number;
  ap_amount: number;
  ar_count: number;
  ap_count: number;
}

export interface DashboardArApAgingDto {
  ar_total: number;
  ap_total: number;
  ar_overdue_total: number;
  ap_overdue_total: number;
  ar_overdue_count: number;
  ap_overdue_count: number;
  buckets: DashboardArApAgingBucketDto[];
}

export interface DashboardTopProductsDto {
  window_days: number;
  total_revenue: number;
  products: Array<{
    product_id: string;
    sku: string;
    name: string;
    category_name: string;
    qty_sold: number;
    revenue: number;
    share_pct: number;
  }>;
  categories: Array<{
    category_id: string;
    name: string;
    revenue: number;
    items_sold: number;
    share_pct: number;
  }>;
}

export interface DashboardPosRiskMonitorDto {
  window_days: number;
  voids_count: number;
  voids_amount: number;
  revoked_pin_voids_count: number;
  refunds_count: number;
  refunds_amount: number;
  pending_refunds_count: number;
  pending_anomalies_count: number;
  anomaly_discrepancy_amount: number;
  open_shortage_claims_count: number;
  open_shortage_amount: number;
  recent_alerts: Array<{
    id: string;
    type: "ANOMALY" | "REFUND" | "VOID";
    title: string;
    branch_name: string;
    amount: number;
    status: string;
    occurred_at: string;
  }>;
}

export interface DashboardClosingReadinessDto {
  period_year_month: string;
  period_label: string;
  status: "READY" | "ATTENTION" | "ACTION_REQUIRED";
  open_periods_count: number;
  locked_periods_count: number;
  reopen_requests_count: number;
  unreconciled_banks_count: number;
  reconciled_30d_count: number;
  pending_payout_batches_count: number;
  pending_payout_amount: number;
}

export interface DashboardBranchLiveShiftsDto {
  open_shifts_count: number;
  closed_today_count: number;
  active_cash_float: number;
  live_sales_total: number;
  shifts: Array<{
    id: string;
    shift_number: string;
    cashier_name: string;
    opened_at: string;
    opening_cash_float: number;
    orders_count: number;
    sales_total: number;
    is_cover_shift: boolean;
  }>;
}

export interface DashboardBranchAttendanceDto {
  date: string;
  active_staff_count: number;
  scheduled_shifts_count: number;
  present_count: number;
  late_count: number;
  half_day_count: number;
  on_leave_count: number;
  sick_count: number;
  absent_count: number;
  pending_leave_requests_count: number;
  attendance_rate_pct: number;
}

export interface DashboardBranchInboundQueueDto {
  open_purchase_orders_count: number;
  open_purchase_orders_amount: number;
  inbound_transfers_count: number;
  outbound_transfers_count: number;
  active_opnames_count: number;
  recent_grn_7d_count: number;
  queue_items: Array<{
    id: string;
    type: "PO" | "TRANSFER_IN" | "OPNAME";
    reference: string;
    subtitle: string;
    status: string;
    href: string;
  }>;
}

export interface DashboardBranchTopSkusDto {
  window_days: number;
  total_units: number;
  total_revenue: number;
  items: Array<{
    product_id: string;
    sku: string;
    name: string;
    qty_sold: number;
    revenue: number;
    on_hand_qty: number;
    share_pct: number;
  }>;
}

export interface DashboardCriticalStockItemDto {
  product_id: string;
  sku: string;
  name: string;
  on_hand_qty: number;
  min_reorder_level: number;
}

export interface DashboardStaffSubmissionsDto {
  pending_count: number;
  revision_needed_count: number;
  approved_30d_count: number;
  items: Array<{
    id: string;
    subject_type: string;
    reference: string;
    summary: string;
    amount: number;
    status: string;
    decision_notes: string | null;
    resubmit_count: number;
    updated_at: string;
  }>;
}

export interface DashboardStaffAttendanceDto {
  date: string;
  has_employee_profile: boolean;
  position_title: string | null;
  shift: {
    shift_name: string;
    start_time: string;
    end_time: string;
  } | null;
  attendance: {
    status: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
    is_verified: boolean;
  } | null;
  leave_quota: number;
  leave_used: number;
  leave_remaining: number;
  pending_leave_requests_count: number;
}

export interface DashboardAccountantQueueDto {
  bills_to_verify_count: number;
  bills_to_verify_amount: number;
  actionable_payroll_count: number;
  open_shortage_claims_count: number;
  open_shortage_claims_amount: number;
  items: Array<{
    id: string;
    type: "PAYROLL" | "BILL";
    reference: string;
    subtitle: string;
    amount: number;
    status: string;
    href: string;
  }>;
}

export interface DashboardPurchasingTrackerDto {
  draft_count: number;
  pending_approval_count: number;
  approved_count: number;
  partial_count: number;
  open_total_amount: number;
  bills_pending_verification_count: number;
  bills_pending_verification_amount: number;
  open_pos: Array<{
    id: string;
    po_number: string;
    supplier_name: string;
    status: string;
    total_amount: number;
    expected_delivery_date: string | null;
  }>;
}

export interface DashboardWarehouseOutboundDto {
  ready_to_ship_count: number;
  partial_delivered_count: number;
  dispatched_7d_count: number;
  hold_oos_count: number;
  orders: Array<{
    id: string;
    so_number: string;
    customer_name: string;
    status: string;
    total_amount: number;
    created_at: string;
  }>;
}

export interface DashboardSalesPipelineDto {
  expiring_quotations_count: number;
  active_orders_count: number;
  active_orders_amount: number;
  my_orders_30d_count: number;
  my_sales_30d_amount: number;
  my_quote_conversion_pct: number;
  expiring_quotations: Array<{
    id: string;
    quotation_number: string;
    customer_name: string;
    total_amount: number;
    valid_until: string;
  }>;
  active_orders: Array<{
    id: string;
    so_number: string;
    customer_name: string;
    status: string;
    total_amount: number;
  }>;
}

export interface DashboardHrOperationsDto {
  period_year_month: string;
  unverified_attendance_count: number;
  pending_leave_requests: Array<{
    id: string;
    employee_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    total_days: number;
  }>;
  payroll_batches: Array<{
    id: string;
    batch_number: string;
    period_year_month: string;
    status: string;
    total_net_amount: number;
  }>;
}

export interface DashboardCashierWorkspaceDto {
  active_shift: {
    id: string;
    shift_number: string;
    device_name: string;
    opened_at: string;
    opening_cash_float: number;
    orders_count: number;
    sales_total: number;
    is_cover_shift: boolean;
  } | null;
  recent_shifts: Array<{
    id: string;
    shift_number: string;
    status: string;
    closing_cash_variance: number;
    closed_at: string | null;
  }>;
  open_shortage_claims_count: number;
  open_shortage_claims_amount: number;
}

export interface DashboardProjectsSummaryDto {
  active_projects_count: number;
  upcoming_milestones_count: number;
  pending_timesheets_count: number;
  submitted_timesheets_count: number;
  pending_billing_count: number;
  weekly_billable_hours: number;
  weekly_non_billable_hours: number;
  active_projects: Array<{
    id: string;
    project_code: string;
    name: string;
    customer_name: string | null;
    status: string;
    avg_progress_pct: number;
    next_milestone_due_date: string | null;
  }>;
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
  kpi_radar?: DashboardKpiRadarDto;
  pos_traffic_heatmap?: DashboardTrafficHeatmapDto | null;
  monthly_sales_target?: DashboardMonthlyTargetDto | null;
  ar_ap_aging?: DashboardArApAgingDto | null;
  top_products_30d?: DashboardTopProductsDto | null;
  pos_risk_monitor?: DashboardPosRiskMonitorDto | null;
  closing_readiness?: DashboardClosingReadinessDto | null;
  payment_method_mix?: DashboardPaymentMethodMixDto | null;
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
  critical_stock_items: DashboardCriticalStockItemDto[];
  sales_trend_14d?: DashboardSalesTrendPointDto[];
  kpi_radar?: DashboardKpiRadarDto;
  pos_traffic_heatmap?: DashboardTrafficHeatmapDto | null;
  monthly_sales_target?: DashboardMonthlyTargetDto | null;
  live_shifts?: DashboardBranchLiveShiftsDto | null;
  today_attendance?: DashboardBranchAttendanceDto | null;
  inbound_queue?: DashboardBranchInboundQueueDto | null;
  top_moving_skus?: DashboardBranchTopSkusDto | null;
  payment_method_mix?: DashboardPaymentMethodMixDto | null;
  projects_summary?: DashboardProjectsSummaryDto | null;
}

export interface DashboardOperationalTaskCounterDto {
  id: string;
  module: string;
  title: string;
  count: number;
  href: string;
}

export interface OperationalStaffDashboardDto {
  view_mode: "OPERATIONAL_STAFF";
  analytics_connection: string;
  generated_at: string;
  roles: string[];
  kpis: {
    my_active_submissions: number;
  };
  tasks: DashboardOperationalTaskCounterDto[];
  my_submissions?: DashboardStaffSubmissionsDto | null;
  my_attendance?: DashboardStaffAttendanceDto | null;
  ar_ap_aging?: DashboardArApAgingDto | null;
  closing_readiness?: DashboardClosingReadinessDto | null;
  accountant_queue?: DashboardAccountantQueueDto | null;
  purchasing_tracker?: DashboardPurchasingTrackerDto | null;
  critical_stock_items?: DashboardCriticalStockItemDto[] | null;
  inbound_queue?: DashboardBranchInboundQueueDto | null;
  warehouse_outbound?: DashboardWarehouseOutboundDto | null;
  sales_pipeline?: DashboardSalesPipelineDto | null;
  today_attendance?: DashboardBranchAttendanceDto | null;
  hr_operations?: DashboardHrOperationsDto | null;
  cashier_workspace?: DashboardCashierWorkspaceDto | null;
  projects_summary?: DashboardProjectsSummaryDto | null;
}

export type DashboardSummaryDto =
  | ExecutiveTaDashboardDto
  | BranchManagerDashboardDto
  | OperationalStaffDashboardDto;

export type DashboardViewMode =
  | "EXECUTIVE_TA"
  | "BRANCH_MANAGER"
  | "OPERATIONAL_STAFF";

export type DashboardColSpan = 3 | 4 | 6 | 8 | 9 | 12;

export type DashboardRowSpan = 1 | 2 | 3;

export interface DashboardWidgetLayoutItemDto {
  id: string;
  visible: boolean;
  col_span: DashboardColSpan;
  row_span: DashboardRowSpan;
}

export interface DashboardQuickAccessPreferenceDto {
  enabled: boolean;
  /** null = default role selection; string[] = explicit ordered list of item href keys */
  items: string[] | null;
}

export interface DashboardPreferenceDto {
  view_mode: DashboardViewMode;
  widgets_layout: DashboardWidgetLayoutItemDto[];
  quick_access: DashboardQuickAccessPreferenceDto;
  is_customized: boolean;
  updated_at: string | null;
}

export interface UpdateDashboardPreferenceRequestDto {
  widgets_layout: DashboardWidgetLayoutItemDto[];
  quick_access: DashboardQuickAccessPreferenceDto;
}
