import type { DocumentSlaDto } from "./common";

export type ProjectStatus =
  | "PROJECT_ACTIVE"
  | "TIMESHEET_SUBMITTED"
  | "MILESTONE_BILLED"
  | "INVOICED"
  | "CLOSED";

export type ProjectMilestoneStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "DELIVERABLE_UPLOADED"
  | "BILLING_REQUESTED"
  | "APPROVED"
  | "INVOICED";

export type ProjectTimesheetStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "BILLED";

export interface ProjectSummaryDto {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  customer_id: string | null;
  customer_code: string | null;
  customer_name: string | null;
  sales_order_id: string | null;
  so_number: string | null;
  project_code: string;
  name: string;
  contract_reference: string | null;
  description: string | null;
  budget_hours: number;
  cost_budget_amount?: number;
  contract_value: number;
  default_hourly_rate: number;
  start_date: string | null;
  due_date: string | null;
  status: ProjectStatus;
  created_by: string | null;
  creator_name: string | null;
  closed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  milestones_count: number;
  avg_milestone_progress_pct: number;
  logged_hours: number;
  approved_hours: number;
  billable_hours: number;
  members_count: number;
}

export interface ProjectMemberDto {
  id: string;
  project_id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  role_label: string;
  hourly_billing_rate: number | null;
  cost_rate_per_hour?: number | null;
  created_at: string | null;
}

export interface ProjectDeliverableMetadata {
  file_name: string;
  mime_type?: string;
  file_size?: number;
  storage_key?: string;
  notes?: string | null;
  uploaded_by_name?: string;
  uploaded_at?: string;
}

export interface ProjectMilestoneDto {
  id: string;
  branch_id: string;
  project_id: string;
  milestone_code: string;
  title: string;
  description: string | null;
  sequence_no: number;
  due_date: string | null;
  progress_pct: number;
  billing_amount: number;
  status: ProjectMilestoneStatus;
  deliverable_file_path: string | null;
  deliverable_metadata: ProjectDeliverableMetadata | null;
  deliverable_uploaded_by_name: string | null;
  deliverable_uploaded_at: string | null;
  billing_date: string | null;
  billing_requested_by: string | null;
  billing_requested_by_name: string | null;
  billing_requested_at: string | null;
  approval_item_id: string | null;
  approval_status: string | null;
  approval_tier_level: number | null;
  approval_rule_code: string | null;
  approval_sla?: DocumentSlaDto | null;
  approved_by_name: string | null;
  approved_at: string | null;
  sales_invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  invoiced_by_name: string | null;
  invoiced_at: string | null;
  created_at: string | null;
}

export interface ProjectTimesheetEntryDto {
  id: string;
  timesheet_id: string;
  project_id: string;
  milestone_id: string | null;
  milestone_code: string | null;
  milestone_title: string | null;
  work_date: string;
  task_title: string;
  activity_notes: string;
  hours: number;
  is_billable: boolean;
  hourly_rate: number;
  billable_amount: number;
  status: ProjectTimesheetStatus;
  sales_invoice_id: string | null;
}

export interface ProjectTimesheetDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  project_id: string;
  project_code: string | null;
  project_name: string | null;
  user_id: string;
  worker_name: string;
  timesheet_number: string;
  period_start: string;
  period_end: string;
  total_hours: number;
  billable_hours: number;
  non_billable_hours: number;
  status: ProjectTimesheetStatus;
  notes: string | null;
  decision_notes: string | null;
  created_by: string | null;
  submitted_by: string | null;
  submitted_by_name: string | null;
  submitted_at: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  approval_item_id: string | null;
  approval_status: string | null;
  approval_tier_level: number | null;
  approval_rule_code: string | null;
  approval_sla?: DocumentSlaDto | null;
  sales_invoice_id: string | null;
  entries: ProjectTimesheetEntryDto[];
  created_at: string | null;
  updated_at: string | null;
}

export interface ProjectsOverviewResponse {
  summary: {
    active_projects: number;
    timesheet_submitted_projects: number;
    milestone_billed_projects: number;
    invoiced_projects: number;
    closed_projects: number;
    total_contract_value: number;
    total_budget_hours: number;
    pending_billing_requests: number;
  };
  projects: ProjectSummaryDto[];
  lookups: {
    customers: Array<{ id: string; code: string; name: string }>;
    sales_orders: Array<{
      id: string;
      so_number: string;
      customer_id: string;
      total_amount: number;
      status: string;
    }>;
    users: Array<{ id: string; full_name: string; email: string | null; branch_id: string | null }>;
  };
}

export interface ProjectProfitabilityResponse {
  project_id: string;
  project_code: string;
  project_name: string;
  status: ProjectStatus | string;
  summary: {
    contract_value: number;
    invoiced_milestone_revenue: number;
    gl_project_revenue: number;
    recognized_revenue: number;
    cost_budget_amount: number;
    internal_labor_cost: number;
    total_approved_hours: number;
    po_committed_cost: number;
    supplier_bill_cost: number;
    manual_journal_cost: number;
    direct_cost: number;
    total_actual_cost: number;
    budget_variance: number;
    budget_utilization_pct: number | null;
    net_profit: number;
    profit_margin_pct: number;
  };
  labor_breakdown: Array<{
    user_id: string;
    member_name: string;
    role_label: string;
    cost_rate_per_hour: number;
    approved_hours: number;
    billable_hours: number;
    labor_cost: number;
  }>;
  purchase_orders: Array<{
    id: string;
    po_number: string;
    supplier_name: string;
    status: string;
    currency_code: string;
    amount_idr: number;
  }>;
  supplier_bills: Array<{
    id: string;
    bill_number: string;
    supplier_name: string;
    status: string;
    currency_code: string;
    due_date: string | null;
    amount_idr: number;
  }>;
  manual_journals: Array<{
    journal_id: string;
    journal_number: string;
    posting_date: string;
    description: string;
    coa_code: string;
    coa_name: string;
    amount_idr: number;
  }>;
}

export interface ProjectDetailResponse {
  project: ProjectSummaryDto;
  hours_breakdown: {
    budget_hours: number;
    logged_hours: number;
    approved_hours: number;
    billable_hours: number;
    non_billable_hours: number;
    billed_hours: number;
    remaining_budget_hours: number;
  };
  members: ProjectMemberDto[];
  milestones: ProjectMilestoneDto[];
  timesheets: ProjectTimesheetDto[];
  profitability?: ProjectProfitabilityResponse;
}

export interface ProjectBillingQueueItemDto extends ProjectMilestoneDto {
  branch_code: string | null;
  branch_name: string | null;
  project_code: string | null;
  project_name: string | null;
  project_status: ProjectStatus | null;
  customer_id: string | null;
  customer_name: string | null;
  approved_billable_hours: number;
}

export interface ProjectTimesheetsResponse {
  summary: {
    draft_count: number;
    submitted_count: number;
    approved_count: number;
    rejected_count: number;
    billed_count: number;
    total_hours: number;
    billable_hours: number;
    non_billable_hours: number;
  };
  timesheets: ProjectTimesheetDto[];
}

export interface ProjectTimesheetsSummaryResponse {
  totals: {
    staff_count: number;
    projects_count: number;
    total_approved_hours: number;
    billable_hours: number;
    non_billable_hours: number;
    billed_hours: number;
    billable_value: number;
  };
  by_staff: Array<{
    user_id: string;
    worker_name: string;
    worker_email: string | null;
    branch_id: string;
    branch_name: string | null;
    approved_timesheets_count: number;
    total_approved_hours: number;
    billable_hours: number;
    non_billable_hours: number;
    billed_hours: number;
    billable_value: number;
  }>;
  by_project: Array<{
    project_id: string;
    project_code: string;
    project_name: string;
    total_approved_hours: number;
    billable_hours: number;
    non_billable_hours: number;
    billable_value: number;
  }>;
}
