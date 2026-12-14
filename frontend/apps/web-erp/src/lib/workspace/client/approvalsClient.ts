import type {
  ApprovalItemDto,
  ApprovalShowResponseDto,
  ApprovalSortDir,
  ApprovalSortKey,
  ApprovalsIndexResponseDto,
  ApprovalTabKey,
  BulkApproveResultDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export interface ApprovalsInboxQueryParams {
  tab?: ApprovalTabKey;
  branch_id?: string | null;
  page?: number;
  per_page?: number;
  filter?: string;
  search?: string;
  sort?: ApprovalSortKey;
  dir?: ApprovalSortDir;
  date_from?: string;
  date_to?: string;
}

export interface SubmitApprovalRequestPayload {
  branch_id?: string;
  subject_type: string;
  subject_reference?: string;
  subject_summary: string;
  amount: number;
  has_anomaly_flag?: boolean;
  is_payroll_final?: boolean;
  payroll_sub_batch?: "REGULAR" | "EXECUTIVE" | "OWNER";
  is_period_reopen?: boolean;
}

export interface ApproveApprovalItemPayload {
  version: number;
  decision_notes?: string;
  online_pin?: string;
  override_reason?: string;
  confirm_overpayment?: boolean;
  settlement?: {
    cash_bank_account_id?: string;
    cash_bank_account_name: string;
    payment_date: string;
    transfer_reference: string;
    proof_note?: string;
  };
}

export interface ApprovalDecisionNotePayload {
  version: number;
  decision_notes: string;
}

export interface ResubmitApprovalItemPayload {
  version: number;
  amount?: number;
  subject_summary?: string;
  resubmit_notes?: string;
}

export interface BulkApproveItemsPayload {
  items: Array<{ id: string; version: number }>;
  decision_notes?: string;
}

type ApprovalItemMutationResponse = { item?: ApprovalItemDto } & Record<string, unknown>;
type ApproveItemMutationResponse = { item?: ApprovalItemDto; escalated?: boolean } & Record<string, unknown>;

export async function fetchApprovalsInbox(
  params?: ApprovalsInboxQueryParams,
): Promise<ApiResponse<ApprovalsIndexResponseDto>> {
  const trimmedSearch = params?.search?.trim();
  const suffix = buildQueryString({
    tab: params?.tab,
    branch_id: params?.branch_id && params.branch_id !== "ALL" ? params.branch_id : undefined,
    page: params?.page,
    per_page: params?.per_page,
    filter: params?.filter && params.filter !== "ALL" ? params.filter : undefined,
    search: trimmedSearch ? trimmedSearch : undefined,
    sort: params?.sort,
    dir: params?.dir,
    date_from: params?.date_from || undefined,
    date_to: params?.date_to || undefined,
  });
  return apiRequest<ApprovalsIndexResponseDto>(`/api/approvals${suffix}`, { method: "GET" });
}

export async function fetchApprovalItem(
  approvalId: string,
): Promise<ApiResponse<ApprovalShowResponseDto>> {
  return apiRequest<ApprovalShowResponseDto>(`/api/approvals/${approvalId}`, { method: "GET" });
}

export async function submitApprovalRequest(
  payload: SubmitApprovalRequestPayload,
): Promise<ApiResponse<ApprovalItemMutationResponse>> {
  return postJson<ApprovalItemMutationResponse>("/api/approvals/submit", payload);
}

export async function approveApprovalItem(
  approvalId: string,
  payload: ApproveApprovalItemPayload,
): Promise<ApiResponse<ApproveItemMutationResponse>> {
  return postJson<ApproveItemMutationResponse>(`/api/approvals/${approvalId}/approve`, payload);
}

export async function rejectApprovalItem(
  approvalId: string,
  payload: ApprovalDecisionNotePayload,
): Promise<ApiResponse<ApprovalItemMutationResponse>> {
  return postJson<ApprovalItemMutationResponse>(`/api/approvals/${approvalId}/reject`, payload);
}

export async function requestChangesApprovalItem(
  approvalId: string,
  payload: ApprovalDecisionNotePayload,
): Promise<ApiResponse<ApprovalItemMutationResponse>> {
  return postJson<ApprovalItemMutationResponse>(`/api/approvals/${approvalId}/request-changes`, payload);
}

export async function resubmitApprovalItem(
  approvalId: string,
  payload: ResubmitApprovalItemPayload,
): Promise<ApiResponse<ApprovalItemMutationResponse>> {
  return postJson<ApprovalItemMutationResponse>(`/api/approvals/${approvalId}/resubmit`, payload);
}

export async function bulkApproveItems(
  payload: BulkApproveItemsPayload,
): Promise<ApiResponse<BulkApproveResultDto>> {
  return postJson<BulkApproveResultDto>("/api/approvals/bulk-approve", payload);
}
