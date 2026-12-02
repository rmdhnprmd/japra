import type {
  CoaAccountDto,
  CoaAccountType,
  JournalEntryDto,
  OpeningBalanceSubmissionDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "../helpers";

export function fetchCoaAccounts(
  branchId?: string | null,
): Promise<ApiResponse<{ data: CoaAccountDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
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
