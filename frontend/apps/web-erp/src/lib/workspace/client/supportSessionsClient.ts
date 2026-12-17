import type { TenantSupportSessionDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { postJson } from "./helpers";

export async function fetchTenantSupportSessions(): Promise<
  ApiResponse<{ support_sessions: TenantSupportSessionDto[] }>
> {
  return apiRequest<{ support_sessions: TenantSupportSessionDto[] }>(
    "/api/workspace/support-sessions",
    { method: "GET" },
  );
}

export async function approveTenantSupportSession(
  sessionId: string,
  durationMinutes = 60,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson(`/api/workspace/support-sessions/${sessionId}/approve`, {
    duration_minutes: durationMinutes,
  });
}

export async function rejectTenantSupportSession(
  sessionId: string,
  reason?: string,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson(`/api/workspace/support-sessions/${sessionId}/reject`, {
    reason: reason?.trim() || undefined,
  });
}

export async function revokeTenantSupportSession(
  sessionId: string,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson(`/api/workspace/support-sessions/${sessionId}/revoke`);
}
