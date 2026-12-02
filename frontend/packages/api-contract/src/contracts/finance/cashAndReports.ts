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
