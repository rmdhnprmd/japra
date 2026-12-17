import type {
  AccountingPeriodDetailDto,
  AccountingPeriodDto,
  CashBankAccountDto,
  EmployeeShortageClaimDetailDto,
  EmployeeShortageClaimDto,
  FiscalYearClosingDto,
  FiscalYearClosingPreviewDto,
  TaxAmendmentDetailDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  createIdempotencyKey,
  deleteJson,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export function fetchAccountingPeriods(
  branchId?: string | null,
): Promise<ApiResponse<{ data: AccountingPeriodDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: AccountingPeriodDto[] }>(
    `/api/finance/periods${qs}`,
    { method: "GET" },
  );
}

export function fetchAccountingPeriodDetail(
  periodId: string,
): Promise<ApiResponse<{ data: AccountingPeriodDetailDto }>> {
  return apiRequest<{ data: AccountingPeriodDetailDto }>(
    `/api/finance/periods/${periodId}`,
    { method: "GET" },
  );
}

export function fetchShortageClaimDetail(
  claimId: string,
): Promise<
  ApiResponse<{
    data: EmployeeShortageClaimDetailDto;
    cash_bank_accounts: CashBankAccountDto[];
  }>
> {
  return apiRequest<{
    data: EmployeeShortageClaimDetailDto;
    cash_bank_accounts: CashBankAccountDto[];
  }>(`/api/finance/shortage-claims/${claimId}`, { method: "GET" });
}

export function fetchTaxAmendmentDetail(
  recordId: string,
): Promise<ApiResponse<{ data: TaxAmendmentDetailDto }>> {
  return apiRequest<{ data: TaxAmendmentDetailDto }>(
    `/api/finance/tax-amendments/${recordId}`,
    { method: "GET" },
  );
}

export function ensureAccountingPeriod(payload: {
  branch_id?: string;
  period_year_month: string;
}): Promise<ApiResponse<{ data: AccountingPeriodDto }>> {
  return postJson<{ data: AccountingPeriodDto }>(
    "/api/finance/periods",
    payload,
  );
}

export function lockAccountingPeriod(
  periodId: string,
): Promise<ApiResponse<{ data: AccountingPeriodDto }>> {
  return postJson<{ data: AccountingPeriodDto }>(
    `/api/finance/periods/${periodId}/lock`,
  );
}

export function requestAccountingPeriodLock(
  periodId: string,
): Promise<ApiResponse<{ approval_item_id: string; status: string }>> {
  return postJson(`/api/finance/periods/${periodId}/request-lock`);
}

export function requestAccountingPeriodReopen(
  periodId: string,
  payload: { reason: string },
): Promise<
  ApiResponse<{
    data: AccountingPeriodDto;
    compliance_clearance_required: boolean;
    approval_item_id: string | null;
  }>
> {
  return postJson(`/api/finance/periods/${periodId}/request-reopen`, payload);
}

export function fetchTaxAmendments(
  branchId?: string | null,
): Promise<ApiResponse<{ data: TaxAmendmentRecordDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: TaxAmendmentRecordDto[] }>(
    `/api/finance/tax-amendments${qs}`,
    { method: "GET" },
  );
}

export function createTaxAmendment(payload: {
  branch_id?: string;
  original_period_ym: string;
  amended_period_ym?: string;
  tax_type?: "PPN" | "PB1" | "PPH21" | "PPH23";
  dpp_amount: number;
  tax_amount: number;
  notes?: string;
}): Promise<ApiResponse<{ data: TaxAmendmentRecordDto }>> {
  return postJson<{ data: TaxAmendmentRecordDto }>(
    "/api/finance/tax-amendments",
    payload,
  );
}

export function fileTaxAmendment(
  recordId: string,
  payload: { bpe_number: string; notes?: string },
): Promise<ApiResponse<{ data: TaxAmendmentRecordDto }>> {
  return postJson<{ data: TaxAmendmentRecordDto }>(
    `/api/finance/tax-amendments/${recordId}/file`,
    payload,
  );
}

export function updateTaxAmendment(
  recordId: string,
  payload: {
    original_period_ym: string;
    amended_period_ym: string;
    tax_type: "PPN" | "PB1" | "PPH21" | "PPH23";
    dpp_amount: number;
    tax_amount: number;
    notes?: string | null;
  },
): Promise<ApiResponse<{ data: TaxAmendmentRecordDto }>> {
  return patchJson<{ data: TaxAmendmentRecordDto }>(
    `/api/finance/tax-amendments/${recordId}`,
    payload,
  );
}

export function deleteTaxAmendment(
  recordId: string,
): Promise<ApiResponse<{ deleted_id: string }>> {
  return deleteJson<{ deleted_id: string }>(
    `/api/finance/tax-amendments/${recordId}`,
  );
}

export function fetchShortageClaims(
  branchId?: string | null,
): Promise<ApiResponse<{ data: EmployeeShortageClaimDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: EmployeeShortageClaimDto[] }>(
    `/api/finance/shortage-claims${qs}`,
    { method: "GET" },
  );
}

export function settleShortageClaimCash(
  claimId: string,
  payload: {
    amount: number;
    cash_bank_account_id: string;
    receipt_attachment_key?: string;
    receipt_file?: File | null;
    notes?: string;
  },
): Promise<ApiResponse<{ data: EmployeeShortageClaimDto }>> {
  if (payload.receipt_file) {
    const form = new FormData();
    form.append("amount", String(payload.amount));
    form.append("cash_bank_account_id", payload.cash_bank_account_id);
    form.append("receipt_file", payload.receipt_file);
    if (payload.receipt_attachment_key) {
      form.append("receipt_attachment_key", payload.receipt_attachment_key);
    }
    if (payload.notes) {
      form.append("notes", payload.notes);
    }
    const headers = new Headers();
    headers.set("Idempotency-Key", createIdempotencyKey());
    return apiRequest<{ data: EmployeeShortageClaimDto }>(
      `/api/finance/shortage-claims/${claimId}/cash-settlement`,
      { method: "POST", headers, body: form },
    );
  }
  return postJson<{ data: EmployeeShortageClaimDto }>(
    `/api/finance/shortage-claims/${claimId}/cash-settlement`,
    {
      amount: payload.amount,
      cash_bank_account_id: payload.cash_bank_account_id,
      receipt_attachment_key: payload.receipt_attachment_key,
      notes: payload.notes,
    },
  );
}

export function deductShortageClaimPayroll(
  claimId: string,
  payload: {
    amount?: number;
    monthly_gross_salary?: number;
    auto_cap?: boolean;
    notes?: string;
  },
): Promise<
  ApiResponse<{
    data: EmployeeShortageClaimDto;
    deducted_this_cycle: number;
    carry_forward_balance: number;
  }>
> {
  return postJson(
    `/api/finance/shortage-claims/${claimId}/payroll-deduction`,
    payload,
  );
}

export function requestShortageClaimWriteOff(
  claimId: string,
  payload: { reason: string },
): Promise<ApiResponse<{ approval_item_id: string; status: string }>> {
  return postJson(
    `/api/finance/shortage-claims/${claimId}/request-write-off`,
    payload,
  );
}

export async function downloadShortageClaimsCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
  } = {},
  filename = "shortage-claims.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/shortage-claims/export${qs}`,
    filename,
    "Failed to export Shortage Claims CSV.",
  );
}

export function fetchTaxAmendmentPdfBlob(
  recordId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/finance/tax-amendments/${recordId}/pdf`,
    "Failed to load Tax Amendment PDF.",
    signal,
  );
}

export async function downloadTaxAmendmentPdf(
  recordId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/finance/tax-amendments/${recordId}/pdf`,
    filename,
    "Failed to download Tax Amendment PDF.",
  );
}

export function fetchFiscalYearClosings(
  branchId?: string | null,
): Promise<ApiResponse<{ data: FiscalYearClosingDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: FiscalYearClosingDto[] }>(
    `/api/finance/year-end-closings${qs}`,
    { method: "GET" },
  );
}

export function previewFiscalYearClosing(params: {
  branch_id?: string | null;
  fiscal_year: number;
  retained_earnings_coa_id?: string | null;
}): Promise<ApiResponse<{ data: FiscalYearClosingPreviewDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: FiscalYearClosingPreviewDto }>(
    `/api/finance/year-end-closings/preview${qs}`,
    { method: "GET" },
  );
}

export function executeFiscalYearClosing(payload: {
  branch_id?: string;
  fiscal_year: number;
  retained_earnings_coa_id?: string;
  notes?: string;
}): Promise<ApiResponse<{ data: FiscalYearClosingDto }>> {
  return postJson<{ data: FiscalYearClosingDto }>(
    "/api/finance/year-end-closings",
    payload,
  );
}

export function reverseFiscalYearClosing(
  closingId: string,
  payload: { reason: string },
): Promise<ApiResponse<{ data: FiscalYearClosingDto }>> {
  return postJson<{ data: FiscalYearClosingDto }>(
    `/api/finance/year-end-closings/${closingId}/reverse`,
    payload,
  );
}
