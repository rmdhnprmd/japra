import type {
  PlatformAuditLogDto,
  PlatformDemoLeadDto,
  PlatformHolidayDto,
  PlatformMeResponseDto,
  PlatformModuleDto,
  PlatformPeriodReopenItemDto,
  PlatformPlanDto,
  PlatformPublicSiteSectionDto,
  PlatformPurgeMonitorItemDto,
  PlatformQueueForgetResultDto,
  PlatformQueueOpsOverviewDto,
  PlatformQueueRetryResultDto,
  PlatformRecoveryRequestDto,
  PlatformRegenerateRecoveryCodesDto,
  PlatformServerHealthDto,
  PlatformSubscriptionInvoiceDto,
  PlatformSupportHandoffDto,
  PlatformSupportSessionDto,
  PlatformTenantDto,
  PlatformUserDto,
  PlatformWebhookReplayResultDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "@/lib/workspace/client/helpers";

export const fetchPlatformMe = (): Promise<ApiResponse<PlatformMeResponseDto>> =>
  apiRequest<PlatformMeResponseDto>("/api/platform/auth/me", { method: "GET" });

export const logoutPlatformSession = (): Promise<ApiResponse<{ status: string }>> =>
  postJson<{ status: string }>("/api/platform/auth/logout");

export const fetchPlatformTenants = (params?: { status?: string; search?: string }) =>
  apiRequest<{ tenants: PlatformTenantDto[] }>(
    `/api/platform/tenants${buildQueryString(params ?? {})}`,
    { method: "GET" },
  );

export const updatePlatformTenant = (
  tenantId: string,
  payload: Record<string, unknown>,
) => patchJson<{ tenant: PlatformTenantDto }>(`/api/platform/tenants/${tenantId}`, payload);

export const fetchPlatformDemoLeads = (status?: string) =>
  apiRequest<{ demo_leads: PlatformDemoLeadDto[] }>(
    `/api/platform/demo-leads${buildQueryString({ status })}`,
    { method: "GET" },
  );

export const updatePlatformDemoLead = (leadId: string, payload: Record<string, unknown>) =>
  patchJson<{ demo_lead: PlatformDemoLeadDto }>(`/api/platform/demo-leads/${leadId}`, payload);

export const fetchPlatformRecoveryRequests = (status?: string) =>
  apiRequest<{ recovery_requests: PlatformRecoveryRequestDto[] }>(
    `/api/platform/recovery-requests${buildQueryString({ status })}`,
    { method: "GET" },
  );

export const decidePlatformRecoveryRequest = (
  requestId: string,
  payload: {
    decision: "APPROVE" | "REJECT";
    ktp_verified: boolean;
    nib_verified: boolean;
    siup_verified: boolean;
    akta_verified: boolean;
    verification_notes: string;
  },
) => postJson<{ recovery_request: Record<string, unknown> }>(
  `/api/platform/recovery-requests/${requestId}/decide`,
  payload,
);

export const fetchPlatformPlans = () =>
  apiRequest<{ plans: PlatformPlanDto[] }>("/api/platform/plans", { method: "GET" });

export const createPlatformPlan = (payload: Record<string, unknown>) =>
  postJson<{ plan: PlatformPlanDto }>("/api/platform/plans", payload);

export const updatePlatformPlan = (planId: string, payload: Record<string, unknown>) =>
  patchJson<{ plan: PlatformPlanDto }>(`/api/platform/plans/${planId}`, payload);

export const fetchPlatformSubscriptions = (status?: string) =>
  apiRequest<{
    invoices: PlatformSubscriptionInvoiceDto[];
    purge_monitor: PlatformPurgeMonitorItemDto[];
  }>(`/api/platform/subscriptions/invoices${buildQueryString({ status })}`, { method: "GET" });

export const createPlatformInvoice = (payload: Record<string, unknown>) =>
  postJson<{ invoice: PlatformSubscriptionInvoiceDto }>("/api/platform/subscriptions/invoices", payload);

export const updatePlatformInvoice = (invoiceId: string, payload: Record<string, unknown>) =>
  patchJson<{ invoice: PlatformSubscriptionInvoiceDto }>(`/api/platform/subscriptions/invoices/${invoiceId}`, payload);

export const fetchPlatformModules = () =>
  apiRequest<{ modules: PlatformModuleDto[] }>("/api/platform/modules", { method: "GET" });

export const createPlatformModule = (payload: Record<string, unknown>) =>
  postJson<{ module: PlatformModuleDto }>("/api/platform/modules", payload);

export const upsertTenantModuleEntitlement = (tenantId: string, payload: Record<string, unknown>) =>
  postJson<{ entitlement: Record<string, unknown> }>(`/api/platform/tenants/${tenantId}/modules`, payload);

export const fetchPlatformPeriodReopens = () =>
  apiRequest<{ period_reopens: PlatformPeriodReopenItemDto[] }>("/api/platform/compliance/period-reopens", {
    method: "GET",
  });

export const decidePlatformPeriodReopen = (
  periodId: string,
  payload: { decision: "APPROVE" | "REJECT"; notes: string },
) => postJson<Record<string, unknown>>(`/api/platform/compliance/period-reopens/${periodId}/decide`, payload);

export const fetchPlatformSupportSessions = (status?: string) =>
  apiRequest<{ support_sessions: PlatformSupportSessionDto[] }>(
    `/api/platform/support/sessions${buildQueryString({ status })}`,
    { method: "GET" },
  );

export const createPlatformSupportSession = (payload: {
  tenant_id: string;
  reason: string;
  requested_duration_minutes?: number;
}) => postJson<{ support_session: PlatformSupportSessionDto }>("/api/platform/support/sessions", payload);

export const issuePlatformSupportHandoff = (sessionId: string) =>
  postJson<{ handoff: PlatformSupportHandoffDto }>(`/api/platform/support/sessions/${sessionId}/handoff`);

export const revokePlatformSupportSession = (sessionId: string) =>
  postJson<{ status: string }>(`/api/platform/support/sessions/${sessionId}/revoke`);

export const fetchPlatformPublicSite = () =>
  apiRequest<{ sections: PlatformPublicSiteSectionDto[]; allowed_sections: string[] }>(
    "/api/platform/public-site",
    { method: "GET" },
  );

export const savePlatformPublicSiteDraft = (
  sectionKey: string,
  payload: { locale: string; draft_payload: Record<string, unknown> },
) =>
  apiRequest<{ section: PlatformPublicSiteSectionDto }>(`/api/platform/public-site/${sectionKey}/draft`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const publishPlatformPublicSiteSection = (sectionKey: string) =>
  postJson<{ section: PlatformPublicSiteSectionDto }>(`/api/platform/public-site/${sectionKey}/publish`);

export const fetchPlatformHealth = () =>
  apiRequest<PlatformServerHealthDto>("/api/platform/system/health", { method: "GET" });

export const fetchPlatformQueueOps = (webhookStatus?: string) =>
  apiRequest<PlatformQueueOpsOverviewDto>(
    `/api/platform/system/queue${buildQueryString({ webhook_status: webhookStatus })}`,
    { method: "GET" },
  );

export const retryPlatformFailedJobs = (uuids: string[]) =>
  postJson<PlatformQueueRetryResultDto>("/api/platform/system/queue/failed-jobs/retry", { uuids });

export const forgetPlatformFailedJobs = (uuids: string[]) =>
  postJson<PlatformQueueForgetResultDto>("/api/platform/system/queue/failed-jobs/forget", { uuids });

export const replayPlatformWebhooks = (kind: "PAYMENT" | "CHANNEL", ids: string[]) =>
  postJson<PlatformWebhookReplayResultDto>("/api/platform/system/queue/webhooks/replay", {
    kind,
    ids,
  });

export const fetchPlatformAuditLogs = (params?: { action?: string; tenant_id?: string }) =>
  apiRequest<{ audit_logs: PlatformAuditLogDto[] }>(
    `/api/platform/system/audit-logs${buildQueryString(params ?? {})}`,
    { method: "GET" },
  );

export const fetchPlatformHolidays = () =>
  apiRequest<{ holidays: PlatformHolidayDto[] }>("/api/platform/system/holidays", { method: "GET" });

export const createPlatformHoliday = (payload: { holiday_date: string; name: string }) =>
  postJson<{ holiday: PlatformHolidayDto }>("/api/platform/system/holidays", payload);

export const deletePlatformHoliday = (holidayId: string) =>
  deleteJson<{ status: string }>(`/api/platform/system/holidays/${holidayId}`);

export const fetchPlatformAdmins = () =>
  apiRequest<{ platform_admins: PlatformUserDto[] }>("/api/platform/system/admins", { method: "GET" });

export const createPlatformAdmin = (payload: Record<string, unknown>) =>
  postJson<{ platform_admin: PlatformUserDto }>("/api/platform/system/admins", payload);

export const updatePlatformAdmin = (adminId: string, payload: Record<string, unknown>) =>
  patchJson<{ platform_admin: PlatformUserDto }>(`/api/platform/system/admins/${adminId}`, payload);

export const regeneratePlatformRecoveryCodes = (payload: {
  current_password: string;
  code: string;
}) =>
  postJson<PlatformRegenerateRecoveryCodesDto>(
    "/api/platform/auth/mfa/recovery-codes/regenerate",
    payload,
  );
