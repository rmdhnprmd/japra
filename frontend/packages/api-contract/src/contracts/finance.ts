export type CoaAccountType =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "COGS"
  | "EXPENSE";

export type AccountingPeriodStatus =
  | "OPEN"
  | "LOCKED"
  | "REOPENED_48H"
  | "PENDING_COMPLIANCE_CLEARANCE"
  | "REOPEN_REJECTED_BY_COMPLIANCE";

export interface ApBillLineDto {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface ApThreeWayMatchDto {
  matched: boolean;
  is_po_linked: boolean;
  po_subtotal: number;
  grn_received_subtotal: number;
  bill_subtotal: number;
  bill_tax: number;
  mismatch_reason: string | null;
}

export interface ApBillDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  supplier_id: string;
  supplier_name: string | null;
  supplier_bank_code?: string | null;
  supplier_bank_account_number?: string | null;
  supplier_bank_account_holder?: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  bill_number: string;
  vendor_invoice_no: string | null;
  tax_invoice_no: string | null;
  status: string;
  total_amount: number;
  paid_amount: number;
  remaining_balance: number;
  due_date: string | null;
  created_by: string | null;
  created_by_name: string | null;
  verified_by_name: string | null;
  approved_by_name: string | null;
  paid_by_name: string | null;
  last_payment_reference: string | null;
  sod_path: string;
  three_way_match: ApThreeWayMatchDto;
  lines: ApBillLineDto[];
}

export interface CoaAccountDto {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  account_type: CoaAccountType;
  is_interbranch_clearing: boolean;
  is_system_account: boolean;
}

export interface OpeningBalanceSubmissionDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  subject_reference: string | null;
  subject_summary: string | null;
  amount: number;
  status: string;
  maker_name: string | null;
  action_payload: Record<string, unknown> | null;
  created_at: string | null;
}

export interface JournalEntryLineDto {
  id: string;
  coa_id: string;
  coa_code: string | null;
  coa_name: string | null;
  debit: number;
  credit: number;
  memo: string | null;
}

export interface JournalEntryDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  journal_number: string;
  source_type: string;
  source_id: string | null;
  reversal_of_journal_id: string | null;
  is_reversed: boolean;
  posting_date: string | null;
  transaction_date: string | null;
  status: string;
  description: string | null;
  created_by_name: string | null;
  lines: JournalEntryLineDto[];
}

export interface PendingManualJournalApprovalDto {
  id: string;
  branch_name: string | null;
  subject_reference: string | null;
  subject_summary: string | null;
  amount: number;
  status: string;
  tier_level: number;
  maker_name: string | null;
}

export interface CashBankAccountDto {
  id: string;
  branch_id: string;
  branch_name?: string | null;
  coa_id?: string;
  coa_code: string | null;
  coa_name?: string | null;
  name: string;
  account_type: "CASH" | "BANK";
  bank_name?: string | null;
  account_number?: string | null;
  balance: number;
  is_active?: boolean;
  last_reconciled_at?: string | null;
  last_reconciled_balance?: number | null;
}

export interface BankStatementLineDto {
  id: string;
  line_date: string | null;
  reference_no: string | null;
  description: string;
  amount: number;
  direction: "DEBIT" | "CREDIT";
  is_matched: boolean;
  matched_journal_entry_id: string | null;
}

export interface BankReconciliationDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  cash_bank_account_id: string;
  account_name: string | null;
  reconciliation_number: string;
  statement_date: string | null;
  statement_ending_balance: number;
  book_balance_snapshot: number;
  difference_amount: number;
  status: "DRAFT" | "PENDING_APPROVAL" | "RECONCILED";
  notes: string | null;
  reconciled_at: string | null;
  lines: BankStatementLineDto[];
}

export interface FinancialReportAccountRow {
  coa_id: string;
  code: string;
  name: string;
  account_type: CoaAccountType;
  is_interbranch_clearing: boolean;
  debit: number;
  credit: number;
  net_balance: number;
  amount?: number;
  balance?: number;
}

export interface TrialBalanceReportDto {
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  elimination_applied: boolean;
  eliminated_interbranch_accounts: FinancialReportAccountRow[];
  rows: FinancialReportAccountRow[];
  totals: {
    debit: number;
    credit: number;
    is_balanced: boolean;
  };
}

export interface ProfitAndLossReportDto {
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  elimination_applied: boolean;
  sections: {
    revenue: FinancialReportAccountRow[];
    cogs: FinancialReportAccountRow[];
    expenses: FinancialReportAccountRow[];
  };
  summary: {
    total_revenue: number;
    total_cogs: number;
    gross_profit: number;
    total_expenses: number;
    net_profit: number;
  };
}

export interface BalanceSheetReportDto {
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  elimination_applied: boolean;
  eliminated_interbranch_accounts: FinancialReportAccountRow[];
  sections: {
    assets: FinancialReportAccountRow[];
    liabilities: FinancialReportAccountRow[];
    equity: FinancialReportAccountRow[];
  };
  summary: {
    total_assets: number;
    total_liabilities: number;
    total_equity: number;
    current_period_net_profit: number;
    total_liabilities_and_equity: number;
    is_balanced: boolean;
  };
}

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
