import type {
  BalanceSheetReportDto,
  BankReconciliationDetailDto,
  BankReconciliationDto,
  CashBankAccountDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "../helpers";

export function fetchCashBankOverview(branchId?: string | null): Promise<
  ApiResponse<{
    accounts: CashBankAccountDto[];
    reconciliations: BankReconciliationDto[];
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/finance/cash-bank${qs}`, { method: "GET" });
}

export function fetchBankReconciliationDetail(
  recId: string,
): Promise<ApiResponse<{ data: BankReconciliationDetailDto }>> {
  return apiRequest<{ data: BankReconciliationDetailDto }>(
    `/api/finance/cash-bank/reconciliations/${recId}`,
    { method: "GET" },
  );
}

export function createCashBankAccount(payload: {
  branch_id?: string;
  coa_id?: string;
  coa_code?: string;
  name: string;
  account_type: "CASH" | "BANK" | "XENDIT_CLEARING";
  bank_name?: string;
  account_number?: string;
  opening_balance?: number;
}): Promise<ApiResponse<{ data: CashBankAccountDto }>> {
  return postJson<{ data: CashBankAccountDto }>(
    "/api/finance/cash-bank/accounts",
    payload,
  );
}

export function createBankReconciliation(payload: {
  branch_id?: string;
  cash_bank_account_id: string;
  statement_date: string;
  statement_ending_balance: number;
  notes?: string;
  lines: Array<{
    line_date: string;
    reference_no?: string;
    description: string;
    amount: number;
    direction: "CREDIT" | "DEBIT";
  }>;
}): Promise<ApiResponse<{ data: BankReconciliationDto }>> {
  return postJson<{ data: BankReconciliationDto }>(
    "/api/finance/cash-bank/reconciliations",
    payload,
  );
}

export function matchBankReconciliation(
  recId: string,
  payload: {
    matches?: Array<{
      statement_line_id: string;
      journal_entry_id?: string | null;
    }>;
    create_adjustment_for_diff?: boolean;
    adjustment_notes?: string;
  },
): Promise<
  ApiResponse<{ data: BankReconciliationDto; approval_item_id?: string }>
> {
  return postJson(
    `/api/finance/cash-bank/reconciliations/${recId}/match`,
    payload,
  );
}

export function fetchTrialBalance(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<ApiResponse<TrialBalanceReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<TrialBalanceReportDto>(
    `/api/finance/reports/trial-balance${qs}`,
    { method: "GET" },
  );
}

export function fetchProfitLoss(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<ApiResponse<ProfitAndLossReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<ProfitAndLossReportDto>(
    `/api/finance/reports/profit-loss${qs}`,
    { method: "GET" },
  );
}

export function fetchBalanceSheet(
  params: {
    branch_id?: string | null;
    as_of_date?: string | null;
  } = {},
): Promise<ApiResponse<BalanceSheetReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<BalanceSheetReportDto>(
    `/api/finance/reports/balance-sheet${qs}`,
    { method: "GET" },
  );
}
