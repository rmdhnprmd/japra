import type {
  ProjectBillingQueueItemDto,
  ProjectDetailResponse,
  ProjectMemberDto,
  ProjectMilestoneDto,
  ProjectProfitabilityResponse,
  ProjectsOverviewResponse,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, createIdempotencyKey, deleteJson, patchJson, postJson } from "./helpers";

export function fetchProjects(params: {
  branch_id?: string;
  status?: string;
  q?: string;
} = {}): Promise<ApiResponse<ProjectsOverviewResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<ProjectsOverviewResponse>(`/api/projects${qs}`, { method: "GET" });
}

export function fetchProjectDetail(projectId: string): Promise<ApiResponse<ProjectDetailResponse>> {
  return apiRequest<ProjectDetailResponse>(`/api/projects/${projectId}`, { method: "GET" });
}

export function fetchProjectProfitability(
  projectId: string,
): Promise<ApiResponse<ProjectProfitabilityResponse>> {
  return apiRequest<ProjectProfitabilityResponse>(`/api/projects/${projectId}/profitability`, {
    method: "GET",
  });
}

export function createProject(payload: {
  branch_id?: string;
  customer_id?: string | null;
  sales_order_id?: string | null;
  project_code?: string;
  name: string;
  contract_reference?: string;
  description?: string;
  budget_hours?: number;
  cost_budget_amount?: number;
  contract_value?: number;
  default_hourly_rate?: number;
  start_date?: string;
  due_date?: string;
}): Promise<ApiResponse<ProjectDetailResponse>> {
  return postJson<ProjectDetailResponse>("/api/projects", payload);
}

export function updateProject(
  projectId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<ProjectDetailResponse>> {
  return patchJson<ProjectDetailResponse>(`/api/projects/${projectId}`, payload);
}

export function closeProject(projectId: string): Promise<ApiResponse<ProjectDetailResponse>> {
  return postJson<ProjectDetailResponse>(`/api/projects/${projectId}/close`);
}

export function upsertProjectMember(
  projectId: string,
  payload: {
    user_id: string;
    role_label?: string;
    hourly_billing_rate?: number | null;
    cost_rate_per_hour?: number | null;
  },
): Promise<ApiResponse<{ member: ProjectMemberDto }>> {
  return postJson<{ member: ProjectMemberDto }>(`/api/projects/${projectId}/members`, payload);
}

export function removeProjectMember(
  projectId: string,
  memberId: string,
): Promise<ApiResponse<{ status: string }>> {
  return deleteJson<{ status: string }>(`/api/projects/${projectId}/members/${memberId}`);
}

export function createProjectMilestone(
  projectId: string,
  payload: {
    milestone_code?: string;
    title: string;
    description?: string;
    due_date?: string;
    progress_pct?: number;
    billing_amount: number;
  },
): Promise<ApiResponse<{ milestone: ProjectMilestoneDto }>> {
  return postJson<{ milestone: ProjectMilestoneDto }>(
    `/api/projects/${projectId}/milestones`,
    payload,
  );
}

export function updateProjectMilestone(
  projectId: string,
  milestoneId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<{ milestone: ProjectMilestoneDto }>> {
  return patchJson<{ milestone: ProjectMilestoneDto }>(
    `/api/projects/${projectId}/milestones/${milestoneId}`,
    payload,
  );
}

export function uploadMilestoneDeliverable(
  projectId: string,
  milestoneId: string,
  payload: { file?: File | null; file_name?: string; file_path?: string; notes?: string; progress_pct?: number },
): Promise<ApiResponse<{ milestone: ProjectMilestoneDto }>> {
  const headers = new Headers();
  headers.set("Idempotency-Key", createIdempotencyKey());
  if (payload.file) {
    const form = new FormData();
    form.append("file", payload.file);
    if (payload.notes) form.append("notes", payload.notes);
    if (payload.progress_pct !== undefined) form.append("progress_pct", String(payload.progress_pct));
    return apiRequest<{ milestone: ProjectMilestoneDto }>(
      `/api/projects/${projectId}/milestones/${milestoneId}/deliverables`,
      { method: "POST", headers, body: form },
    );
  }
  return postJson<{ milestone: ProjectMilestoneDto }>(
    `/api/projects/${projectId}/milestones/${milestoneId}/deliverables`,
    {
      file_name: payload.file_name,
      file_path: payload.file_path,
      notes: payload.notes,
      progress_pct: payload.progress_pct,
    },
    { headers },
  );
}

export function requestMilestoneBilling(
  projectId: string,
  milestoneId: string,
  payload: { billing_amount?: number; billing_date?: string; notes?: string },
): Promise<ApiResponse<{ milestone: ProjectMilestoneDto; approval_item_id: string; approval_status: string }>> {
  return postJson(`/api/projects/${projectId}/milestones/${milestoneId}/request-billing`, payload);
}

export function decideMilestoneBilling(
  projectId: string,
  milestoneId: string,
  payload: { decision: "APPROVE" | "REQUEST_REVISION" | "REJECT"; decision_notes?: string },
): Promise<ApiResponse<{ milestone: ProjectMilestoneDto; approval_status: string; escalated: boolean }>> {
  return postJson(`/api/projects/${projectId}/milestones/${milestoneId}/decide-billing`, payload);
}

export function issueMilestoneInvoice(
  projectId: string,
  milestoneId: string,
  payload: {
    customer_id?: string;
    invoice_date?: string;
    due_date?: string;
    tax_rate?: number;
    tax_invoice_no?: string;
    notes?: string;
  },
): Promise<ApiResponse<{ sales_invoice: { id: string; invoice_number: string }; journal_entry_id: string; milestone: ProjectMilestoneDto }>> {
  return postJson(`/api/projects/${projectId}/milestones/${milestoneId}/issue-invoice`, payload);
}

export function fetchBillingQueue(
  branchId?: string,
): Promise<ApiResponse<{ items: ProjectBillingQueueItemDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ items: ProjectBillingQueueItemDto[] }>(`/api/projects/billing-queue${qs}`, {
    method: "GET",
  });
}
