import type {
  ProjectTimesheetDto,
  ProjectTimesheetsResponse,
  ProjectTimesheetsSummaryResponse,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "./helpers";

export interface TimesheetEntryInput {
  milestone_id?: string | null;
  work_date: string;
  task_title: string;
  activity_notes: string;
  hours: number;
  is_billable: boolean;
}

export function fetchProjectTimesheets(params: {
  branch_id?: string;
  project_id?: string;
  status?: string;
  user_id?: string;
} = {}): Promise<ApiResponse<ProjectTimesheetsResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<ProjectTimesheetsResponse>(`/api/projects/timesheets${qs}`, { method: "GET" });
}

export function createProjectTimesheet(payload: {
  project_id: string;
  period_start: string;
  period_end: string;
  notes?: string;
  entries: TimesheetEntryInput[];
}): Promise<ApiResponse<{ timesheet: ProjectTimesheetDto }>> {
  return postJson<{ timesheet: ProjectTimesheetDto }>("/api/projects/timesheets", payload);
}

export function updateProjectTimesheet(
  timesheetId: string,
  payload: {
    period_start?: string;
    period_end?: string;
    notes?: string;
    entries?: TimesheetEntryInput[];
  },
): Promise<ApiResponse<{ timesheet: ProjectTimesheetDto }>> {
  return patchJson<{ timesheet: ProjectTimesheetDto }>(
    `/api/projects/timesheets/${timesheetId}`,
    payload,
  );
}

export function submitProjectTimesheet(
  timesheetId: string,
): Promise<
  ApiResponse<{
    timesheet: ProjectTimesheetDto;
    approval_item_id: string;
    escalated: boolean;
    rule_code: string | null;
  }>
> {
  return postJson(`/api/projects/timesheets/${timesheetId}/submit`);
}

export function decideProjectTimesheet(
  timesheetId: string,
  payload: {
    decision: "APPROVE" | "REQUEST_REVISION" | "REJECT";
    decision_notes?: string;
  },
): Promise<ApiResponse<{ timesheet: ProjectTimesheetDto }>> {
  return postJson<{ timesheet: ProjectTimesheetDto }>(
    `/api/projects/timesheets/${timesheetId}/decide`,
    payload,
  );
}

export function fetchTimesheetsSummary(params: {
  branch_id?: string;
  project_id?: string;
  period_start?: string;
  period_end?: string;
} = {}): Promise<ApiResponse<ProjectTimesheetsSummaryResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<ProjectTimesheetsSummaryResponse>(`/api/projects/timesheets/summary${qs}`, {
    method: "GET",
  });
}
