export type PayrollBatchScope = "REGULAR_STAFF" | "EXECUTIVE_OFFICER" | "OWNER_PAYROLL";

export type PayrollBatchStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "VERIFIED"
  | "VERIFIED_BY_ACCOUNTANT"
  | "PENDING_APPROVAL"
  | "AWAITING_AUDITOR_SIGN_OFF"
  | "APPROVED_FOR_DISBURSEMENT"
  | "PARTIALLY_FAILED_DISBURSEMENT"
  | "DISBURSED"
  | "REJECTED"
  | "REJECTED_BY_AUDITOR";

export interface HrEmployeeDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_code: string | null;
  user_id: string | null;
  staff_id: string | null;
  employee_code: string;
  full_name: string;
  contact_email: string | null;
  phone_number: string | null;
  employment_type: string;
  position_title: string | null;
  department: string | null;
  ptkp_status: string;
  bank_code: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  monthly_base_salary: number | null;
  salary_visible: boolean;
  salary_redacted: boolean;
  is_executive: boolean;
  batch_scope: PayrollBatchScope;
  nik_masked: string | null;
  npwp_masked: string | null;
  has_tax_vault_record: boolean;
  joined_at: string | null;
  annual_leave_quota: number;
  annual_leave_used: number;
  annual_leave_remaining: number;
  open_shortage_claim_balance: number;
  can_reset_credentials: boolean;
  status: string;
  created_at: string | null;
}

export interface UpsertEmployeePayload {
  branch_id?: string | null;
  user_id?: string | null;
  employee_code?: string;
  full_name: string;
  contact_email?: string | null;
  phone_number?: string | null;
  employment_type?: "PERMANENT" | "CONTRACT" | "PROBATION" | "PART_TIME";
  position_title?: string | null;
  department?: string | null;
  ptkp_status?: string;
  bank_code?: string | null;
  bank_account_number?: string | null;
  bank_account_holder?: string | null;
  monthly_base_salary?: number;
  is_executive?: boolean;
  nik?: string | null;
  npwp?: string | null;
  joined_at?: string | null;
  annual_leave_quota?: number;
  status?: "ACTIVE" | "INACTIVE" | "TERMINATED";
}

export interface ResetStaffCredentialsPayload {
  new_password?: string | null;
  new_pos_pin?: string | null;
  bm_pos_pin?: string | null;
  online_pin?: string | null;
}

export interface ResetStaffCredentialsResponseDto {
  employee_id: string;
  user_id: string;
  staff_id: string;
  full_name: string;
  force_change_credentials: boolean;
  password_updated: boolean;
  pos_pin_updated: boolean;
  revoked_sessions_count: number;
  audit_event_type: string;
}

export interface HrAttendanceDto {
  id: string;
  branch_id: string;
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  attendance_date: string;
  status: "PRESENT" | "LATE" | "ABSENT" | "LEAVE" | "SICK" | "HALF_DAY";
  clock_in_at: string | null;
  clock_out_at: string | null;
  overtime_hours: number;
  source: string;
  notes: string | null;
  recorded_by: string | null;
  recorded_by_name: string | null;
  verified_by: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
}

export interface HrWorkShiftDto {
  id: string;
  branch_id: string;
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  shift_date: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  notes: string | null;
  created_by_name: string | null;
}

export interface HrLeaveRequestDto {
  id: string;
  branch_id: string;
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  annual_leave_remaining: number;
  leave_type: "ANNUAL" | "SICK" | "UNPAID" | "MATERNITY" | "EMERGENCY";
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requested_by_name: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_notes: string | null;
}

export interface PayrollBatchItemDto {
  id: string;
  employee_id: string;
  employee_code: string | null;
  employee_name: string | null;
  bank_code: string | null;
  bank_account_number: string | null;
  base_salary: number;
  allowances_amount: number;
  overtime_amount: number;
  pph21_mode: "NET" | "GROSS_UP";
  pph21_gross_up_allowance: number;
  gross_salary: number;
  pph21_employee: number;
  bpjs_kes_employee: number;
  bpjs_jht_employee: number;
  bpjs_jp_employee: number;
  bpjs_kes_employer: number;
  bpjs_jkk_employer: number;
  bpjs_jkm_employer: number;
  bpjs_jht_employer: number;
  bpjs_jp_employer: number;
  bpjs_employer_total: number;
  shortage_claim_deduction: number;
  shortage_claim_carry_forward: number;
  net_take_home_pay: number;
}

export interface PayoutBatchItemDto {
  id: string;
  payroll_batch_item_id: string | null;
  recipient_reference_id: string;
  bank_code: string;
  account_number: string;
  account_holder_name: string;
  amount: number;
  xendit_disbursement_id: string | null;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  failure_code: string | null;
  retry_count: number;
  disbursed_at: string | null;
}

export interface PayrollBatchDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_code: string | null;
  run_group_id: string;
  batch_number: string;
  period_year_month: string;
  batch_scope: PayrollBatchScope;
  status: PayrollBatchStatus;
  redacted: boolean;
  requires_auditor_oversight: boolean;
  auditor_challenge_expires_at: string | null;
  auditor_challenge_consumed_at: string | null;
  auditor_signed_at: string | null;
  auditor_decision_reason: string | null;
  recipient_count: number;
  total_gross_amount: number | null;
  total_pph21_amount: number | null;
  total_bpjs_employee: number | null;
  total_bpjs_employer: number | null;
  total_shortage_deduction: number | null;
  total_net_amount: number | null;
  created_by: string | null;
  created_by_name: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  disbursed_by_name: string | null;
  disbursed_at: string | null;
  approval_item_id: string | null;
  notes: string | null;
  created_at: string | null;
  items: PayrollBatchItemDto[];
  payout_batch: {
    id: string;
    batch_reference: string;
    status: string;
    total_recipients: number;
    total_amount: number;
    items: PayoutBatchItemDto[];
  } | null;
}

export interface PayrollBatchesIndexDto {
  data: PayrollBatchDto[];
  meta: {
    branch_has_hr_or_accountant: boolean;
    bm_fallback_active: boolean;
    can_draft: boolean;
    can_verify: boolean;
    can_disburse: boolean;
  };
}

export interface CreatePayrollRunPayload {
  branch_id?: string | null;
  period_year_month: string;
  include_owner?: boolean;
  default_pph21_mode?: "NET" | "GROSS_UP";
  auto_calculate_bpjs?: boolean;
  auto_deduct_shortage_claims?: boolean;
  auto_cap_shortage?: boolean;
  notes?: string | null;
  entries?: Array<{
    employee_id: string;
    base_salary?: number;
    allowances_amount?: number;
    overtime_amount?: number;
    pph21_mode?: "NET" | "GROSS_UP";
    pph21_employee?: number;
    auto_calculate_bpjs?: boolean;
    auto_deduct_shortage_claims?: boolean;
    auto_cap_shortage?: boolean;
    shortage_claim_deduction?: number;
  }>;
}

export interface AuditorOversightSummaryDto {
  payroll_batch_id: string;
  batch_number: string;
  period_year_month: string;
  batch_scope: PayrollBatchScope;
  status: PayrollBatchStatus;
  tenant_legal_name: string | null;
  tenant_display_name: string | null;
  branch_name: string | null;
  recipient_count: number;
  total_gross_amount: number;
  total_net_amount: number;
  expires_at: string | null;
  consumed_at: string | null;
  signed_at: string | null;
  auditor_decision_reason: string | null;
  is_expired: boolean;
  is_consumed: boolean;
  can_decide: boolean;
}
