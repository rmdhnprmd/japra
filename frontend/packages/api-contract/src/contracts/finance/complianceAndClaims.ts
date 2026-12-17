import type { ApprovalTimelineEntryDto } from "../approvals";
import type { DocumentTraceDto } from "../common";

export type AccountingPeriodStatus =
  | "OPEN"
  | "LOCKED"
  | "REOPENED_48H"
  | "PENDING_COMPLIANCE_CLEARANCE"
  | "REOPEN_REJECTED_BY_COMPLIANCE";

export interface AccountingPeriodDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  period_year_month: string;
  status: AccountingPeriodStatus;
  reopen_count: number;
  reopen_window_ends_at: string | null;
  reopen_reason: string | null;
  compliance_clearance_status: string | null;
  compliance_clearance_notes: string | null;
  locked_at: string | null;
}

export interface TaxAmendmentRecordDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  pos_order_id: string | null;
  original_period_ym: string;
  amended_period_ym: string | null;
  tax_type: "PPN" | "PB1" | "PPH21" | "PPH23";
  dpp_amount: number;
  tax_amount: number;
  status:
    | "TAX_RETROACTIVE_AMENDMENT_REQUIRED"
    | "EXPORTED_DRAFT"
    | "AMENDMENT_FILED";
  bpe_number: string | null;
  filed_by_name: string | null;
  filed_at: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface EmployeeShortageClaimDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  employee_user_id: string;
  employee_name: string | null;
  source_type: string;
  source_reference_id: string | null;
  total_claim_amount: number;
  deducted_amount: number;
  remaining_balance: number;
  status: "OPEN" | "PARTIALLY_SETTLED" | "FULLY_SETTLED" | "WRITTEN_OFF";
  settlement_method:
    | "CASH_SETTLEMENT"
    | "PAYROLL_DEDUCTION"
    | "WRITE_OFF"
    | null;
  receipt_attachment_key: string | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  resolution_notes: string | null;
}

export interface PeriodPreLockGuardItemDto {
  key: string;
  passed: boolean;
  count: number;
  failed_sync_count?: number;
  quarantined_count?: number;
  concurrent_opname_count?: number;
  pending_anomaly_audits?: number;
  label: string;
  detail: string;
}

export interface AccountingPeriodDetailDto extends AccountingPeriodDto {
  branch_code?: string | null;
  locked_by_name?: string | null;
  reopen_requested_by_name?: string | null;
  reopen_requested_at?: string | null;
  compliance_decided_by_name?: string | null;
  compliance_decided_at?: string | null;
  pre_lock_guards: PeriodPreLockGuardItemDto[];
  active_approval?: {
    id: string;
    subject_type: string;
    status: string;
    tier_level: number;
  } | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface EmployeeShortageClaimDetailDto extends EmployeeShortageClaimDto {
  created_at?: string | null;
  updated_at?: string | null;
  cash_bank_account_id?: string | null;
  cash_bank_account_name?: string | null;
  settlement_journal_entry_id?: string | null;
  settlement_journal_number?: string | null;
  last_payroll_batch_id?: string | null;
  active_write_off_approval_id?: string | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface TaxAmendmentDetailDto extends TaxAmendmentRecordDto {
  branch_code?: string | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface FiscalYearClosingDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code: string | null;
  fiscal_year: number;
  closing_date: string | null;
  status: "CLOSED" | "REVERSED";
  retained_earnings_coa_id: string;
  retained_earnings_code: string | null;
  retained_earnings_name: string | null;
  closing_journal_entry_id: string;
  closing_journal_number: string | null;
  reversal_journal_entry_id: string | null;
  reversal_journal_number: string | null;
  total_revenue: number;
  total_cogs: number;
  total_expenses: number;
  net_income: number;
  closed_by_name: string | null;
  closed_at: string | null;
  reversed_by_name: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  notes: string | null;
}

export interface FiscalYearClosingChecklistItemDto {
  key: string;
  passed: boolean;
  label: string;
  detail: string;
}

export interface FiscalYearClosingPreviewLineDto {
  coa_id: string | null;
  coa_code: string;
  coa_name: string;
  account_type: string;
  debit: number;
  credit: number;
  memo: string;
}

export interface FiscalYearClosingPreviewDto {
  fiscal_year: number;
  closing_date: string;
  branch_id: string;
  branch_name: string;
  retained_earnings_account: {
    id: string | null;
    code: string;
    name: string;
    account_type: string;
    will_auto_create: boolean;
  };
  existing_closing: FiscalYearClosingDto | null;
  summary: {
    total_revenue: number;
    total_cogs: number;
    total_expenses: number;
    net_income: number;
    line_count: number;
    total_debit: number;
    total_credit: number;
  };
  lines: FiscalYearClosingPreviewLineDto[];
  checklist: FiscalYearClosingChecklistItemDto[];
  can_close: boolean;
}
