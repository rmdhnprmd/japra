import type {
  AccountingPeriodDetailDto,
  AccountingPeriodDto,
  CashBankAccountDto,
  EmployeeShortageClaimDetailDto,
  EmployeeShortageClaimDto,
  TaxAmendmentDetailDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "../helpers";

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
    notes?: string;
  },
): Promise<ApiResponse<{ data: EmployeeShortageClaimDto }>> {
  return postJson<{ data: EmployeeShortageClaimDto }>(
    `/api/finance/shortage-claims/${claimId}/cash-settlement`,
    payload,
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
