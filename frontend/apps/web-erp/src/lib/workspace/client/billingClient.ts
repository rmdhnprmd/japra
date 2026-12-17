import type {
  PublicPlanDto,
  WorkspaceBillingCheckoutPayload,
  WorkspaceBillingCheckoutResponseDto,
  WorkspaceBillingOverviewDto,
  WorkspaceSubscriptionInvoiceDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { postJson } from "./helpers";

export async function fetchWorkspaceBillingOverview(): Promise<
  ApiResponse<WorkspaceBillingOverviewDto>
> {
  return apiRequest<WorkspaceBillingOverviewDto>("/api/workspace/billing", {
    method: "GET",
  });
}

export async function fetchWorkspaceBillingInvoices(): Promise<
  ApiResponse<{ invoices: WorkspaceSubscriptionInvoiceDto[] }>
> {
  return apiRequest<{ invoices: WorkspaceSubscriptionInvoiceDto[] }>(
    "/api/workspace/billing/invoices",
    { method: "GET" },
  );
}

export async function initiateWorkspaceBillingCheckout(
  payload: WorkspaceBillingCheckoutPayload,
): Promise<ApiResponse<WorkspaceBillingCheckoutResponseDto>> {
  return postJson<WorkspaceBillingCheckoutResponseDto>(
    "/api/workspace/billing/checkout",
    payload,
  );
}

export async function fetchPublicPlanCatalog(): Promise<
  ApiResponse<{
    plans: PublicPlanDto[];
    annual_discount_pct: number;
    ppn_rate: number;
    currency: string;
  }>
> {
  return apiRequest("/api/public/plans", { method: "GET" });
}
