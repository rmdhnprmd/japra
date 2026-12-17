export type PayrollRunType = "MONTHLY" | "THR";
export type Pph21Mode = "GROSS" | "NET" | "NETT" | "GROSS_UP";
export type JkkRiskClass = "CLASS_1" | "CLASS_2" | "CLASS_3" | "CLASS_4" | "CLASS_5";
export type PayrollBatchScope = "REGULAR_STAFF" | "EXECUTIVE_OFFICER" | "OWNER_PAYROLL";
export type PayrollDisburseChannel = "XENPAYOUTS" | "BANK_TRANSFER" | "BANK_FILE_EXPORT";
export type BankExportFormat = "BCA_KLIKBISNIS" | "MANDIRI_MCM" | "BNI" | "BRI";
export type PayslipPasswordMode = "NONE" | "BIRTH_DATE" | "NIK";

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
  fixed_allowance_amount?: number | null;
  bpjs_kes_number?: string | null;
  bpjs_tk_number?: string | null;
  salary_visible: boolean;
  salary_redacted: boolean;
  is_executive: boolean;
  batch_scope: PayrollBatchScope;
  nik_masked: string | null;
  npwp_masked: string | null;
  has_tax_vault_record: boolean;
  joined_at: string | null;
  resigned_at?: string | null;
  birth_date?: string | null;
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
  fixed_allowance_amount?: number;
  bpjs_kes_number?: string | null;
  bpjs_tk_number?: string | null;
  is_executive?: boolean;
  nik?: string | null;
  npwp?: string | null;
  joined_at?: string | null;
  resigned_at?: string | null;
  birth_date?: string | null;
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
  thr_amount?: number;
  bonus_amount?: number;
  pph21_mode: Pph21Mode;
  pph21_gross_up_allowance: number;
  pph21_employer_borne?: number;
  gross_salary: number;
  pph21_employee: number;
  pph21_ter_category?: string | null;
  pph21_ter_rate_percent?: number | null;
  pph21_taxable_gross?: number;
  pph21_annual_reconciliation_adjustment?: number;
  pph21_calculation_method?: string;
  pph21_breakdown_json?: Record<string, unknown> | null;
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
  channel?: PayrollDisburseChannel;
  bank_code: string;
  account_number: string;
  account_holder_name: string;
  amount: number;
  xendit_disbursement_id: string | null;
  external_reference?: string | null;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  transfer_status?: "PENDING" | "DISBURSED" | "FAILED";
  provider_status?: string | null;
  provider_updated_at?: string | null;
  failure_code: string | null;
  failure_reason?: string | null;
  retry_count: number;
  disbursed_at: string | null;
}

export interface PayslipDistributionDto {
  id: string;
  payroll_batch_item_id: string;
  employee_id: string;
  channel: "EMAIL" | "WHATSAPP";
  recipient_masked: string | null;
  status: "PENDING" | "SENT" | "FAILED";
  attempt_count: number;
  password_mode: PayslipPasswordMode;
  failure_reason: string | null;
  sent_at: string | null;
  last_attempt_at: string | null;
}

export interface PayslipDistributionResponseDto {
  status?: string;
  data: PayslipDistributionDto[];
  summary: {
    total: number;
    sent: number;
    failed: number;
    pending: number;
  };
}

export interface PayrollBatchDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_code: string | null;
  run_group_id: string;
  batch_number: string;
  period_year_month: string;
  run_type?: PayrollRunType;
  thr_holiday_date?: string | null;
  is_year_end_reconciliation?: boolean;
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
  total_thr_amount?: number | null;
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
    channel?: PayrollDisburseChannel;
    bank_export_format?: BankExportFormat | null;
    exported_at?: string | null;
    manual_confirmed_at?: string | null;
    manual_transfer_reference?: string | null;
    status: string;
    total_recipients: number;
    total_amount: number;
    items: PayoutBatchItemDto[];
  } | null;
  payslip_distributions?: PayslipDistributionDto[];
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
  run_type?: PayrollRunType;
  thr_holiday_date?: string | null;
  include_owner?: boolean;
  default_pph21_mode?: Pph21Mode;
  auto_calculate_bpjs?: boolean;
  auto_calculate_pph21?: boolean;
  force_annual_reconciliation?: boolean;
  auto_deduct_shortage_claims?: boolean;
  auto_cap_shortage?: boolean;
  notes?: string | null;
  entries?: Array<{
    employee_id: string;
    base_salary?: number;
    allowances_amount?: number;
    overtime_amount?: number;
    thr_amount?: number;
    bonus_amount?: number;
    pph21_mode?: Pph21Mode;
    pph21_employee?: number;
    auto_calculate_bpjs?: boolean;
    auto_calculate_pph21?: boolean;
    auto_deduct_shortage_claims?: boolean;
    auto_cap_shortage?: boolean;
    shortage_claim_deduction?: number;
  }>;
}

export interface PayrollStatutoryConfigDto {
  id: string | null;
  tenant_id: string;
  bpjs_kes_enabled: boolean;
  bpjs_tk_enabled: boolean;
  bpjs_kes_cap: number;
  bpjs_jp_cap: number;
  jkk_risk_class: JkkRiskClass;
  jkk_rate: number;
  jkk_rate_percent: number;
  bpjs_kes_employee_rate: number;
  bpjs_kes_employer_rate: number;
  bpjs_jht_employee_rate: number;
  bpjs_jht_employer_rate: number;
  bpjs_jp_employee_rate: number;
  bpjs_jp_employer_rate: number;
  bpjs_jkm_employer_rate: number;
  default_pph21_method: "GROSS" | "NETT" | "GROSS_UP";
  payslip_password_mode?: PayslipPasswordMode;
  company_npwp: string | null;
  tax_signer_name: string | null;
  tax_signer_npwp: string | null;
  updated_at: string | null;
}

export interface JkkRiskOptionDto {
  code: JkkRiskClass;
  rate: number;
  rate_percent: number;
  label: string;
}

export interface PayrollStatutoryConfigResponseDto {
  data: PayrollStatutoryConfigDto;
  jkk_risk_options: JkkRiskOptionDto[];
  can_edit: boolean;
}

export interface UpdatePayrollStatutoryConfigPayload {
  bpjs_kes_enabled?: boolean;
  bpjs_tk_enabled?: boolean;
  bpjs_kes_cap?: number;
  bpjs_jp_cap?: number;
  jkk_risk_class?: JkkRiskClass;
  bpjs_kes_employee_rate?: number;
  bpjs_kes_employer_rate?: number;
  bpjs_jht_employee_rate?: number;
  bpjs_jht_employer_rate?: number;
  bpjs_jp_employee_rate?: number;
  bpjs_jp_employer_rate?: number;
  bpjs_jkm_employer_rate?: number;
  default_pph21_method?: "GROSS" | "NETT" | "GROSS_UP";
  payslip_password_mode?: PayslipPasswordMode;
  company_npwp?: string | null;
  tax_signer_name?: string | null;
  tax_signer_npwp?: string | null;
}

export interface ThrPreviewItemDto {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  batch_scope: PayrollBatchScope;
  redacted: boolean;
  joined_at: string | null;
  service_months: number;
  eligibility: "FULL" | "PRO_RATA" | "INELIGIBLE_UNDER_1_MONTH" | "INELIGIBLE_NO_JOIN_DATE" | "INELIGIBLE_NOT_YET_JOINED";
  prorate_ratio: number;
  fixed_wage_basis: number | null;
  thr_amount: number | null;
  pph21_ter_category: string | null;
  pph21_ter_rate_percent: number | null;
  estimated_pph21: number | null;
  estimated_net_thr: number | null;
  same_month_prior_gross: number | null;
  combined_period_gross: number | null;
}

export interface ThrPreviewResponseDto {
  period_year_month: string;
  thr_holiday_date: string;
  summary: {
    total_employees: number;
    eligible_employees: number;
    total_thr_amount: number;
    total_estimated_pph21: number;
    total_estimated_net: number;
  };
  items: ThrPreviewItemDto[];
}

export interface AuditorOversightSummaryDto {
  payroll_batch_id: string;
  batch_number: string;
  period_year_month: string;
  run_type?: PayrollRunType;
  thr_holiday_date?: string | null;
  is_year_end_reconciliation?: boolean;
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
