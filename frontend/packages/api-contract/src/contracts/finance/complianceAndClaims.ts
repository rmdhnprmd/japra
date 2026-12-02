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
