import type {
  BankReconciliationDetailDto,
  BankReconciliationDto,
  CashBankAccountDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "../helpers";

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
  currency_code?: string;
  opening_balance?: number;
}): Promise<ApiResponse<{ data: CashBankAccountDto }>> {
  return postJson<{ data: CashBankAccountDto }>(
    "/api/finance/cash-bank/accounts",
    payload,
  );
}

export function updateCashBankAccount(
  accountId: string,
  payload: {
    name: string;
    bank_name?: string | null;
    account_number?: string | null;
  },
): Promise<ApiResponse<{ data: CashBankAccountDto }>> {
  return patchJson<{ data: CashBankAccountDto }>(
    `/api/finance/cash-bank/accounts/${accountId}`,
    payload,
  );
}

export function updateCashBankAccountStatus(
  accountId: string,
  is_active: boolean,
): Promise<ApiResponse<{ data: CashBankAccountDto }>> {
  return patchJson<{ data: CashBankAccountDto }>(
    `/api/finance/cash-bank/accounts/${accountId}/status`,
    { is_active },
  );
}

export function transferCashBankFunds(payload: {
  branch_id?: string;
  source_account_id: string;
  destination_account_id: string;
  amount: number;
  transfer_date?: string;
  reference?: string;
  notes?: string;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
}): Promise<
  ApiResponse<{
    source_account: CashBankAccountDto;
    destination_account: CashBankAccountDto;
    journal_id: string;
    journal_number: string;
  }>
> {
  return postJson("/api/finance/cash-bank/transfers", payload);
}

export function cancelBankReconciliation(
  recId: string,
): Promise<ApiResponse<{ data: BankReconciliationDto }>> {
  return deleteJson<{ data: BankReconciliationDto }>(
    `/api/finance/cash-bank/reconciliations/${recId}`,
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

export function fetchBankReconciliationPdfBlob(
  recId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/finance/cash-bank/reconciliations/${recId}/pdf`,
    "Failed to load Bank Reconciliation PDF.",
    signal,
  );
}

export async function downloadBankReconciliationPdf(
  recId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/finance/cash-bank/reconciliations/${recId}/pdf`,
    filename,
    "Failed to download Bank Reconciliation PDF.",
  );
}
