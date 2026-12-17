import type {
  CoaAccountDto,
  CoaAccountType,
  JournalEntryDetailDto,
  JournalEntryDto,
  OpeningBalanceSubmissionDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  createIdempotencyKey,
  deleteJson,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export type CoaStatusFilter = "all" | "active" | "archived";

export interface FetchCoaAccountsParams {
  branch_id?: string | null;
  active_only?: boolean;
  status?: CoaStatusFilter;
}

export interface UpdateCoaAccountPayload {
  branch_id?: string | null;
  code?: string;
  name?: string;
  account_type?: CoaAccountType;
  is_interbranch_clearing?: boolean;
}

export function fetchCoaAccounts(
  params?: string | null | FetchCoaAccountsParams,
): Promise<ApiResponse<{ data: CoaAccountDto[] }>> {
  const normalized: FetchCoaAccountsParams =
    typeof params === "string" || params === null || params === undefined
      ? { branch_id: params }
      : params;
  const qs = buildQueryString({
    branch_id: normalized.branch_id,
    active_only: normalized.active_only ? "true" : undefined,
    status:
      normalized.status && normalized.status !== "all"
        ? normalized.status
        : undefined,
  });
  return apiRequest<{ data: CoaAccountDto[] }>(`/api/finance/coa${qs}`, {
    method: "GET",
  });
}

export function createCoaAccount(payload: {
  branch_id?: string | null;
  code: string;
  name: string;
  account_type: CoaAccountType;
  is_interbranch_clearing?: boolean;
}): Promise<ApiResponse<{ data: CoaAccountDto }>> {
  return postJson<{ data: CoaAccountDto }>("/api/finance/coa", payload);
}

export function updateCoaAccount(
  accountId: string,
  payload: UpdateCoaAccountPayload,
): Promise<ApiResponse<{ data: CoaAccountDto }>> {
  return apiRequest<{ data: CoaAccountDto }>(`/api/finance/coa/${accountId}`, {
    method: "PATCH",
    headers: { "Idempotency-Key": createIdempotencyKey() },
    body: JSON.stringify(payload),
  });
}

export function updateCoaAccountStatus(
  accountId: string,
  payload: { is_active: boolean },
): Promise<ApiResponse<{ data: CoaAccountDto }>> {
  return apiRequest<{ data: CoaAccountDto }>(
    `/api/finance/coa/${accountId}/status`,
    {
      method: "PATCH",
      headers: { "Idempotency-Key": createIdempotencyKey() },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteCoaAccount(
  accountId: string,
): Promise<ApiResponse<{ message?: string; deleted_id?: string }>> {
  return deleteJson<{ message?: string; deleted_id?: string }>(
    `/api/finance/coa/${accountId}`,
  );
}

export function fetchOpeningBalances(
  branchId?: string | null,
): Promise<ApiResponse<{ data: OpeningBalanceSubmissionDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: OpeningBalanceSubmissionDto[] }>(
    `/api/finance/opening-balances${qs}`,
    { method: "GET" },
  );
}

export function submitOpeningBalance(payload: {
  branch_id?: string;
  posting_date: string;
  description?: string;
  csv_content?: string;
  entries?: Array<{
    coa_id?: string;
    coa_code?: string;
    debit?: number;
    credit?: number;
    memo?: string;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  }>;
}): Promise<
  ApiResponse<{
    approval_item_id: string;
    status: string;
    lines: unknown[];
    total_amount: number;
  }>
> {
  return postJson("/api/finance/opening-balances", payload);
}

export function fetchJournals(
  params: {
    branch_id?: string | null;
    source_type?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<
  ApiResponse<{
    data: JournalEntryDto[];
    pending_manual_approvals: PendingManualJournalApprovalDto[];
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest(`/api/finance/journals${qs}`, { method: "GET" });
}

export function fetchJournalDetail(
  journalId: string,
): Promise<ApiResponse<{ data: JournalEntryDetailDto }>> {
  return apiRequest<{ data: JournalEntryDetailDto }>(
    `/api/finance/journals/${journalId}`,
    { method: "GET" },
  );
}

export function submitManualJournal(payload: {
  branch_id?: string;
  posting_date: string;
  description: string;
  lines: Array<{
    coa_id?: string;
    coa_code?: string;
    debit?: number;
    credit?: number;
    memo?: string;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  }>;
}): Promise<
  ApiResponse<{ approval_item_id: string; status: string; tier_level: number }>
> {
  return postJson("/api/finance/journals", payload);
}

export function reverseJournalEntry(
  journalId: string,
  payload: { reason: string; posting_date?: string },
): Promise<ApiResponse<{ data: JournalEntryDto }>> {
  return postJson<{ data: JournalEntryDto }>(
    `/api/finance/journals/${journalId}/reverse`,
    payload,
  );
}

export async function downloadJournalsCsv(
  params: {
    branch_id?: string | null;
    source_type?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/journals/export${qs}`,
    filename,
    "Failed to export Journals CSV.",
  );
}

export async function downloadCoaCsv(
  params: {
    branch_id?: string | null;
    status?: CoaStatusFilter;
    account_type?: string | null;
  } = {},
  filename = "chart-of-accounts.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "all" ? params.status : undefined,
    account_type: params.account_type,
  });
  return downloadCsvBlobFile(
    `/api/finance/coa/export${qs}`,
    filename,
    "Failed to export Chart of Accounts CSV.",
  );
}

export function fetchJournalPdfBlob(
  journalId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/finance/journals/${journalId}/pdf`,
    "Failed to load Journal Voucher PDF.",
    signal,
  );
}

export async function downloadJournalPdf(
  journalId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/finance/journals/${journalId}/pdf`,
    filename,
    "Failed to download Journal Voucher PDF.",
  );
}
