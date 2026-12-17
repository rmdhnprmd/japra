import type { ApprovalTimelineEntryDto } from "../approvals";
import type { DocumentTraceDto } from "../common";
import type { CoaAccountType } from "./apAndLedger";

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
  currency_code?: string;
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
  matched_journal_number?: string | null;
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
  status: "DRAFT" | "IN_PROGRESS" | "PENDING_APPROVAL" | "RECONCILED" | "CANCELLED";
  notes: string | null;
  reconciled_at: string | null;
  lines: BankStatementLineDto[];
}

export interface BankReconciliationDetailDto extends BankReconciliationDto {
  account_type?: "CASH" | "BANK" | "XENDIT_CLEARING" | null;
  bank_name?: string | null;
  account_number?: string | null;
  coa_code?: string | null;
  coa_name?: string | null;
  reconciled_by_name?: string | null;
  approved_by_name?: string | null;
  matched_count: number;
  unmatched_count: number;
  approval_item_id?: string | null;
  adjustment_journal?: { id: string; journal_number: string } | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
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
  filters?: {
    cost_center_id: string | null;
    department_id: string | null;
    project_id: string | null;
  };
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

export interface CashFlowAccountDto {
  coa_id: string;
  code: string;
  name: string;
}

export interface CashFlowReportDto {
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  elimination_applied: boolean;
  cash_accounts: CashFlowAccountDto[];
  sections: {
    operating: FinancialReportAccountRow[];
    investing: FinancialReportAccountRow[];
    financing: FinancialReportAccountRow[];
  };
  summary: {
    opening_cash: number;
    operating_net: number;
    investing_net: number;
    financing_net: number;
    net_cash_change: number;
    closing_cash: number;
    ledger_closing_cash: number;
    is_reconciled: boolean;
  };
}

export interface AccountLedgerLineDto {
  line_id: string;
  journal_entry_id: string;
  journal_number: string;
  posting_date: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  source_type: string;
  description: string;
  memo: string | null;
  cost_center_id?: string | null;
  cost_center_code?: string | null;
  cost_center_name?: string | null;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  project_id?: string | null;
  project_code?: string | null;
  project_name?: string | null;
  debit: number;
  credit: number;
  running_balance: number;
}

export interface AccountLedgerReportDto {
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  account: {
    id: string;
    code: string;
    name: string;
    account_type: CoaAccountType;
    normal_side: "DEBIT" | "CREDIT";
  };
  filters: {
    date_from: string | null;
    date_to: string | null;
    source_type: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  };
  summary: {
    opening_balance: number;
    period_debit: number;
    period_credit: number;
    net_movement: number;
    closing_balance: number;
    entry_count: number;
  };
  entries: AccountLedgerLineDto[];
}

export type AgingBucketKey =
  | "current"
  | "days_1_30"
  | "days_31_60"
  | "days_61_90"
  | "days_over_90";

export interface AgingDocumentRowDto {
  id: string;
  document_number: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  status: string;
  issue_date: string;
  due_date: string;
  days_overdue: number;
  bucket: AgingBucketKey;
  total_amount: number;
  settled_amount: number;
  open_balance: number;
}

export interface AgingCounterpartyRowDto {
  counterparty_id: string;
  counterparty_name: string;
  counterparty_phone: string | null;
  current: number;
  days_1_30: number;
  days_31_60: number;
  days_61_90: number;
  days_over_90: number;
  total_outstanding: number;
  overdue_amount: number;
  document_count: number;
  documents: AgingDocumentRowDto[];
}

export interface AgingReportDto {
  report_type: "AR_AGING" | "AP_AGING";
  view_scope: "CONSOLIDATED" | "BRANCH";
  branch_id: string | null;
  branch_name: string;
  as_of_date: string;
  summary: {
    current: number;
    days_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_over_90: number;
    total_outstanding: number;
    total_overdue: number;
    overdue_percentage: number;
    counterparty_count: number;
    document_count: number;
  };
  rows: AgingCounterpartyRowDto[];
}
