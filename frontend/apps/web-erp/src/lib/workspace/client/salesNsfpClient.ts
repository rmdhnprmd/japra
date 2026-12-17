import type { NsfpAllocationDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  patchJson,
  postJson,
} from "./helpers";

export function fetchNsfpAllocations(params?: {
  branch_id?: string | null;
}): Promise<ApiResponse<{ data: NsfpAllocationDto[] }>> {
  const qs = buildQueryString({
    branch_id: params?.branch_id || undefined,
  });
  return apiRequest<{ data: NsfpAllocationDto[] }>(
    `/api/sales/nsfp-allocations${qs}`,
    { method: "GET" },
  );
}

export function createNsfpAllocation(payload: {
  branch_id?: string | null;
  fiscal_year: number;
  transaction_code?: string;
  prefix: string;
  start_number: number;
  end_number: number;
  zero_pad_length?: number;
  notes?: string | null;
}): Promise<ApiResponse<{ data: NsfpAllocationDto }>> {
  return postJson<{ data: NsfpAllocationDto }>(
    "/api/sales/nsfp-allocations",
    payload,
  );
}

export function updateNsfpAllocation(
  allocationId: string,
  payload: { status?: "ACTIVE" | "CLOSED"; notes?: string | null },
): Promise<ApiResponse<{ data: NsfpAllocationDto }>> {
  return patchJson<{ data: NsfpAllocationDto }>(
    `/api/sales/nsfp-allocations/${allocationId}`,
    payload,
  );
}

export function allocateInvoiceNsfp(
  invoiceId: string,
  payload: {
    nsfp_allocation_id?: string | null;
    tax_transaction_code?: string;
    tax_invoice_date?: string;
  } = {},
): Promise<
  ApiResponse<{
    data: {
      sales_invoice_id: string;
      nsfp_allocation_id: string | null;
      tax_invoice_no: string;
      tax_invoice_date: string | null;
      tax_transaction_code: string;
    };
  }>
> {
  return postJson(`/api/sales/invoices/${invoiceId}/allocate-nsfp`, payload);
}

export function downloadSalesEfakturCsv(
  params: { branch_id?: string | null; period_ym: string },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id || undefined,
    period_ym: params.period_ym,
  });
  return downloadCsvBlobFile(
    `/api/sales/nsfp-allocations/exports/efaktur-csv${qs}`,
    filename ?? `efaktur-keluaran-${params.period_ym}.csv`,
    "Failed to export e-Faktur CSV.",
  );
}

export function downloadSalesCoretaxXml(
  params: { branch_id?: string | null; period_ym: string },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id || undefined,
    period_ym: params.period_ym,
  });
  return downloadCsvBlobFile(
    `/api/sales/nsfp-allocations/exports/coretax-xml${qs}`,
    filename ?? `coretax-faktur-keluaran-${params.period_ym}.xml`,
    "Failed to export Coretax XML.",
  );
}
