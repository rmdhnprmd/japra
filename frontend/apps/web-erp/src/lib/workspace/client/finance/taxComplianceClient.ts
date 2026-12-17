import type {
  FiscalAdjustmentType,
  FiscalReconciliationReportDto,
  Pph25EstimateDto,
  SptPpn1111ResultDto,
  TaxComplianceOverviewDto,
  TaxMappingCategory,
  TaxMappingDto,
  TaxPeriodDto,
  WithholdingCategory,
  WithholdingDirection,
  WithholdingStatus,
  WithholdingTaxCertificateDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadCsvBlobFile,
  patchJson,
  postJson,
} from "../helpers";

export function fetchTaxComplianceOverview(params: {
  branch_id?: string | null;
  period_ym?: string;
  fiscal_year?: number;
}): Promise<ApiResponse<TaxComplianceOverviewDto>> {
  const qs = buildQueryString(params);
  return apiRequest<TaxComplianceOverviewDto>(
    `/api/finance/tax-compliance/overview${qs}`,
    { method: "GET" },
  );
}

export function fetchTaxPeriods(
  branchId?: string | null,
): Promise<ApiResponse<{ data: TaxPeriodDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: TaxPeriodDto[] }>(
    `/api/finance/tax-compliance/periods${qs}`,
    { method: "GET" },
  );
}

export function calculateSptPpnPeriod(payload: {
  branch_id?: string | null;
  period_ym: string;
  prior_period_compensation?: number;
  notes?: string;
}): Promise<ApiResponse<{ data: SptPpn1111ResultDto }>> {
  return postJson<{ data: SptPpn1111ResultDto }>(
    "/api/finance/tax-compliance/periods/calculate",
    payload,
  );
}

export function submitTaxPeriod(
  periodId: string,
  payload: { bpe_number: string; ntpn_number?: string; notes?: string },
): Promise<ApiResponse<{ data: TaxPeriodDto }>> {
  return postJson<{ data: TaxPeriodDto }>(
    `/api/finance/tax-compliance/periods/${periodId}/submit`,
    payload,
  );
}

export function downloadEfakturCsv(
  params: {
    branch_id?: string | null;
    period_ym: string;
    direction?: "OUTPUT" | "INPUT";
  },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  const dir = (params.direction ?? "OUTPUT").toLowerCase();
  return downloadCsvBlobFile(
    `/api/finance/tax-compliance/exports/efaktur-csv${qs}`,
    filename ?? `efaktur-${dir}-${params.period_ym}.csv`,
    "Failed to download e-Faktur CSV.",
  );
}

export function downloadCoretaxXml(
  params: {
    branch_id?: string | null;
    period_ym: string;
    direction?: "OUTPUT" | "INPUT";
  },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  const dir = (params.direction ?? "OUTPUT").toLowerCase();
  return downloadCsvBlobFile(
    `/api/finance/tax-compliance/exports/coretax-xml${qs}`,
    filename ?? `coretax-ppn-${dir}-${params.period_ym}.xml`,
    "Failed to download Coretax XML.",
  );
}

export function fetchTaxMappings(): Promise<ApiResponse<{ data: TaxMappingDto[] }>> {
  return apiRequest<{ data: TaxMappingDto[] }>(
    "/api/finance/tax-compliance/mappings",
    { method: "GET" },
  );
}

export function seedDefaultTaxMappings(): Promise<
  ApiResponse<{ data: TaxMappingDto[] }>
> {
  return postJson<{ data: TaxMappingDto[] }>(
    "/api/finance/tax-compliance/mappings/seed-defaults",
    {},
  );
}

export function createTaxMapping(payload: {
  code: string;
  name: string;
  tax_category: TaxMappingCategory;
  tax_object_code: string;
  rate_npwp: number;
  rate_non_npwp: number;
  is_active?: boolean;
}): Promise<ApiResponse<{ data: TaxMappingDto }>> {
  return postJson<{ data: TaxMappingDto }>(
    "/api/finance/tax-compliance/mappings",
    payload,
  );
}

export function deleteTaxMapping(
  mappingId: string,
): Promise<ApiResponse<{ message?: string }>> {
  return deleteJson<{ message?: string }>(
    `/api/finance/tax-compliance/mappings/${mappingId}`,
  );
}

export function fetchEbupotCertificates(params: {
  branch_id?: string | null;
  period_ym?: string;
  tax_category?: WithholdingCategory;
}): Promise<ApiResponse<{ data: WithholdingTaxCertificateDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: WithholdingTaxCertificateDto[] }>(
    `/api/finance/tax-compliance/ebupot${qs}`,
    { method: "GET" },
  );
}

export function createEbupotCertificate(payload: {
  branch_id?: string | null;
  period_ym: string;
  direction: WithholdingDirection;
  tax_category: WithholdingCategory;
  tax_mapping_id?: string | null;
  tax_object_code: string;
  certificate_number?: string;
  certificate_date: string;
  counterparty_type: "SUPPLIER" | "CUSTOMER" | "OTHER";
  counterparty_id?: string | null;
  counterparty_name: string;
  counterparty_npwp?: string | null;
  dpp_amount: number;
  tax_rate: number;
  status?: "DRAFT" | "ISSUED" | "REPORTED";
  notes?: string;
}): Promise<ApiResponse<{ data: WithholdingTaxCertificateDto }>> {
  return postJson<{ data: WithholdingTaxCertificateDto }>(
    "/api/finance/tax-compliance/ebupot",
    payload,
  );
}

export function updateEbupotCertificate(
  certificateId: string,
  payload: { status?: WithholdingStatus; notes?: string },
): Promise<ApiResponse<{ data: WithholdingTaxCertificateDto }>> {
  return patchJson<{ data: WithholdingTaxCertificateDto }>(
    `/api/finance/tax-compliance/ebupot/${certificateId}`,
    payload,
  );
}

export function downloadEbupotCsv(
  params: {
    branch_id?: string | null;
    period_ym: string;
    tax_category?: WithholdingCategory;
  },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/tax-compliance/ebupot/export-csv${qs}`,
    filename ?? `ebupot-unifikasi-${params.period_ym}.csv`,
    "Failed to download e-Bupot CSV.",
  );
}

export function downloadEbupotXml(
  params: {
    branch_id?: string | null;
    period_ym: string;
    tax_category?: WithholdingCategory;
  },
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/tax-compliance/ebupot/export-xml${qs}`,
    filename ?? `ebupot-unifikasi-${params.period_ym}.xml`,
    "Failed to download e-Bupot XML.",
  );
}

export function fetchFiscalReconciliation(params: {
  branch_id?: string | null;
  fiscal_year: number;
}): Promise<ApiResponse<{ data: FiscalReconciliationReportDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: FiscalReconciliationReportDto }>(
    `/api/finance/tax-compliance/fiscal-reconciliation${qs}`,
    { method: "GET" },
  );
}

export function createFiscalReconciliationItem(payload: {
  branch_id?: string | null;
  fiscal_year: number;
  coa_id: string;
  adjustment_type: FiscalAdjustmentType;
  amount: number;
  tax_basis_reference?: string;
  notes?: string;
}): Promise<ApiResponse<{ data: FiscalReconciliationReportDto }>> {
  return postJson<{ data: FiscalReconciliationReportDto }>(
    "/api/finance/tax-compliance/fiscal-reconciliation/items",
    payload,
  );
}

export function deleteFiscalReconciliationItem(
  itemId: string,
): Promise<ApiResponse<{ message?: string }>> {
  return deleteJson<{ message?: string }>(
    `/api/finance/tax-compliance/fiscal-reconciliation/items/${itemId}`,
  );
}

export function fetchPph25Estimate(params: {
  branch_id?: string | null;
  fiscal_year: number;
}): Promise<ApiResponse<{ data: Pph25EstimateDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: Pph25EstimateDto }>(
    `/api/finance/tax-compliance/pph25-estimate${qs}`,
    { method: "GET" },
  );
}
