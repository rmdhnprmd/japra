import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";

export function fetchAuditorOversight(
  token: string,
): Promise<ApiResponse<{ data: AuditorOversightSummaryDto }>> {
  return apiRequest<{ data: AuditorOversightSummaryDto }>(
    `/api/public/auditor-oversight/${encodeURIComponent(token)}`,
  );
}

export function submitAuditorOversightDecision(
  token: string,
  payload: {
    decision: "APPROVE" | "REJECT";
    reason?: string;
    turnstile_token: string;
  },
): Promise<ApiResponse<{ data: AuditorOversightSummaryDto }>> {
  return apiRequest<{ data: AuditorOversightSummaryDto }>(
    `/api/public/auditor-oversight/${encodeURIComponent(token)}/decide`,
    {
      method: "POST",
      headers: {
        "CF-Turnstile-Response": payload.turnstile_token,
      },
      body: JSON.stringify({
        decision: payload.decision,
        reason: payload.reason,
        turnstile_token: payload.turnstile_token,
      }),
    },
  );
}
