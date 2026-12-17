import type {
  AccountLedgerReportDto,
  AgingReportDto,
  BalanceSheetReportDto,
  CashFlowReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  type PdfBlobResult,
} from "../helpers";

export function fetchTrialBalance(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<ApiResponse<TrialBalanceReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<TrialBalanceReportDto>(
    `/api/finance/reports/trial-balance${qs}`,
    { method: "GET" },
  );
}

export function fetchProfitLoss(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  } = {},
): Promise<ApiResponse<ProfitAndLossReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<ProfitAndLossReportDto>(
    `/api/finance/reports/profit-loss${qs}`,
    { method: "GET" },
  );
}

export function fetchBalanceSheet(
  params: {
    branch_id?: string | null;
    as_of_date?: string | null;
  } = {},
): Promise<ApiResponse<BalanceSheetReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<BalanceSheetReportDto>(
    `/api/finance/reports/balance-sheet${qs}`,
    { method: "GET" },
  );
}

export function fetchCashFlow(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<ApiResponse<CashFlowReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<CashFlowReportDto>(
    `/api/finance/reports/cash-flow${qs}`,
    { method: "GET" },
  );
}

export function fetchTrialBalancePdfBlob(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/trial-balance/pdf${qs}`,
    "Failed to load Trial Balance PDF.",
    signal,
  );
}

export async function downloadTrialBalancePdf(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/trial-balance/pdf${qs}`,
    filename,
    "Failed to export Trial Balance PDF.",
  );
}

export function fetchProfitLossPdfBlob(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/profit-loss/pdf${qs}`,
    "Failed to load Profit & Loss PDF.",
    signal,
  );
}

export async function downloadProfitLossPdf(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/profit-loss/pdf${qs}`,
    filename,
    "Failed to export Profit & Loss PDF.",
  );
}

export function fetchBalanceSheetPdfBlob(
  params: {
    branch_id?: string | null;
    as_of_date?: string | null;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/balance-sheet/pdf${qs}`,
    "Failed to load Balance Sheet PDF.",
    signal,
  );
}

export async function downloadBalanceSheetPdf(
  params: {
    branch_id?: string | null;
    as_of_date?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/balance-sheet/pdf${qs}`,
    filename,
    "Failed to export Balance Sheet PDF.",
  );
}

export async function downloadTrialBalanceCsv(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/trial-balance/csv${qs}`,
    filename,
    "Failed to export Trial Balance CSV.",
  );
}

export async function downloadProfitLossCsv(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/profit-loss/csv${qs}`,
    filename,
    "Failed to export Profit & Loss CSV.",
  );
}

export async function downloadBalanceSheetCsv(
  params: {
    branch_id?: string | null;
    as_of_date?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/balance-sheet/csv${qs}`,
    filename,
    "Failed to export Balance Sheet CSV.",
  );
}

export function fetchCashFlowPdfBlob(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/cash-flow/pdf${qs}`,
    "Failed to load Cash Flow PDF.",
    signal,
  );
}

export async function downloadCashFlowPdf(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/cash-flow/pdf${qs}`,
    filename,
    "Failed to export Cash Flow PDF.",
  );
}

export async function downloadCashFlowCsv(
  params: {
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/cash-flow/csv${qs}`,
    filename,
    "Failed to export Cash Flow CSV.",
  );
}

export function fetchAccountLedger(params: {
  coa_id: string;
  branch_id?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  source_type?: string | null;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
}): Promise<ApiResponse<AccountLedgerReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<AccountLedgerReportDto>(
    `/api/finance/reports/account-ledger${qs}`,
    { method: "GET" },
  );
}

export function fetchAccountLedgerPdfBlob(
  params: {
    coa_id: string;
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    source_type?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  },
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/account-ledger/pdf${qs}`,
    "Failed to load Account Ledger PDF.",
    signal,
  );
}

export async function downloadAccountLedgerPdf(
  params: {
    coa_id: string;
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    source_type?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  },
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/account-ledger/pdf${qs}`,
    filename,
    "Failed to export Account Ledger PDF.",
  );
}

export async function downloadAccountLedgerCsv(
  params: {
    coa_id: string;
    branch_id?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    source_type?: string | null;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  },
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/account-ledger/csv${qs}`,
    filename,
    "Failed to export Account Ledger CSV.",
  );
}

export function fetchArAging(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
): Promise<ApiResponse<AgingReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<AgingReportDto>(`/api/finance/reports/ar-aging${qs}`, {
    method: "GET",
  });
}

export function fetchArAgingPdfBlob(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/ar-aging/pdf${qs}`,
    "Failed to load AR Aging PDF.",
    signal,
  );
}

export async function downloadArAgingPdf(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/ar-aging/pdf${qs}`,
    filename,
    "Failed to export AR Aging PDF.",
  );
}

export async function downloadArAgingCsv(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/ar-aging/csv${qs}`,
    filename,
    "Failed to export AR Aging CSV.",
  );
}

export function fetchApAging(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
): Promise<ApiResponse<AgingReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<AgingReportDto>(`/api/finance/reports/ap-aging${qs}`, {
    method: "GET",
  });
}

export function fetchApAgingPdfBlob(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/reports/ap-aging/pdf${qs}`,
    "Failed to load AP Aging PDF.",
    signal,
  );
}

export async function downloadApAgingPdf(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/reports/ap-aging/pdf${qs}`,
    filename,
    "Failed to export AP Aging PDF.",
  );
}

export async function downloadApAgingCsv(
  params: { branch_id?: string | null; as_of_date?: string | null } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/reports/ap-aging/csv${qs}`,
    filename,
    "Failed to export AP Aging CSV.",
  );
}
