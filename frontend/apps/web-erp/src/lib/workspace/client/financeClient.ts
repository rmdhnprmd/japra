import type {
  AccountingPeriodDto,
  ApBillDto,
  BalanceSheetReportDto,
  BankReconciliationDto,
  CashBankAccountDto,
  CoaAccountDto,
  CoaAccountType,
  EmployeeShortageClaimDto,
  JournalEntryDto,
  OpeningBalanceSubmissionDto,
  PendingManualJournalApprovalDto,
  ProfitAndLossReportDto,
  TaxAmendmentRecordDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export function fetchApBills(
  branchId?: string | null,
): Promise<
  ApiResponse<{ data: ApBillDto[]; cash_bank_accounts: CashBankAccountDto[] }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{
    data: ApBillDto[];
    cash_bank_accounts: CashBankAccountDto[];
  }>(`/api/finance/ap${qs}`, { method: "GET" });
}

export function verifyBillThreeWay(
  billId: string,
): Promise<
  ApiResponse<{ data: ApBillDto; approval_item_id: string; sod_path: string }>
> {
  return postJson(`/api/finance/ap/${billId}/verify-3way`);
}

export function escalateVerifyBill(
  billId: string,
): Promise<ApiResponse<{ approval_item_id: string; status: string }>> {
  return postJson(`/api/finance/ap/${billId}/escalate-verify`);
}

export function payApBill(
  billId: string,
  payload: {
    amount?: number;
    cash_bank_account_id: string;
    payment_date?: string;
    transfer_reference: string;
    notes?: string;
  },
): Promise<ApiResponse<{ data: ApBillDto; sod_path: string }>> {
  return postJson(`/api/finance/ap/${billId}/pay`, payload);
}

export function requestApEmergencySettlement(
  billId: string,
  payload?: { amount?: number },
): Promise<ApiResponse<{ approval_item_id: string; status: string }>> {
  return postJson(
    `/api/finance/ap/${billId}/request-settlement`,
    payload ?? {},
  );
}

export function fetchCoaAccounts(
  branchId?: string | null,
): Promise<ApiResponse<{ data: CoaAccountDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: CoaAccountDto[] }>(`/api/finance/coa${qs}`, {
    method: "GET",
  });
}

export function createCoaAccount(payload: {
  branch_id?: string | null;
  code: string;
  name: string;
  account_type: CoaAccountType;
  is_interbranch_clearing?: boolean;
}): Promise<ApiResponse<{ data: CoaAccountDto }>> {
  return postJson<{ data: CoaAccountDto }>("/api/finance/coa", payload);
}

export function fetchOpeningBalances(
  branchId?: string | null,
): Promise<ApiResponse<{ data: OpeningBalanceSubmissionDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: OpeningBalanceSubmissionDto[] }>(
    `/api/finance/opening-balances${qs}`,
    { method: "GET" },
  );
}

export function submitOpeningBalance(payload: {
  branch_id?: string;
  posting_date: string;
  description?: string;
  csv_content?: string;
  entries?: Array<{
    coa_id?: string;
    coa_code?: string;
    debit?: number;
    credit?: number;
    memo?: string;
  }>;
}): Promise<
  ApiResponse<{
    approval_item_id: string;
    status: string;
    lines: unknown[];
    total_amount: number;
  }>
> {
  return postJson("/api/finance/opening-balances", payload);
}

export function fetchJournals(
  params: {
    branch_id?: string | null;
    source_type?: string | null;
    date_from?: string | null;
    date_to?: string | null;
  } = {},
): Promise<
  ApiResponse<{
    data: JournalEntryDto[];
    pending_manual_approvals: PendingManualJournalApprovalDto[];
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest(`/api/finance/journals${qs}`, { method: "GET" });
}

export function submitManualJournal(payload: {
  branch_id?: string;
  posting_date: string;
  description: string;
  lines: Array<{
    coa_id?: string;
    coa_code?: string;
    debit?: number;
    credit?: number;
    memo?: string;
  }>;
}): Promise<
  ApiResponse<{ approval_item_id: string; status: string; tier_level: number }>
> {
  return postJson("/api/finance/journals", payload);
}

export function reverseJournalEntry(
  journalId: string,
  payload: { reason: string; posting_date?: string },
): Promise<ApiResponse<{ data: JournalEntryDto }>> {
  return postJson<{ data: JournalEntryDto }>(
    `/api/finance/journals/${journalId}/reverse`,
    payload,
  );
}

export function fetchCashBankOverview(branchId?: string | null): Promise<
  ApiResponse<{
    accounts: CashBankAccountDto[];
    reconciliations: BankReconciliationDto[];
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/finance/cash-bank${qs}`, { method: "GET" });
}

export function createCashBankAccount(payload: {
  branch_id?: string;
  coa_id?: string;
  coa_code?: string;
  name: string;
  account_type: "CASH" | "BANK" | "XENDIT_CLEARING";
  bank_name?: string;
  account_number?: string;
  opening_balance?: number;
}): Promise<ApiResponse<{ data: CashBankAccountDto }>> {
  return postJson<{ data: CashBankAccountDto }>(
    "/api/finance/cash-bank/accounts",
    payload,
  );
}

export function createBankReconciliation(payload: {
  branch_id?: string;
  cash_bank_account_id: string;
  statement_date: string;
  statement_ending_balance: number;
  notes?: string;
  lines: Array<{
    line_date: string;
    reference_no?: string;
    description: string;
    amount: number;
    direction: "CREDIT" | "DEBIT";
  }>;
}): Promise<ApiResponse<{ data: BankReconciliationDto }>> {
  return postJson<{ data: BankReconciliationDto }>(
    "/api/finance/cash-bank/reconciliations",
    payload,
  );
}

export function matchBankReconciliation(
  recId: string,
  payload: {
    matches?: Array<{
      statement_line_id: string;
      journal_entry_id?: string | null;
    }>;
    create_adjustment_for_diff?: boolean;
    adjustment_notes?: string;
  },
): Promise<
  ApiResponse<{ data: BankReconciliationDto; approval_item_id?: string }>
> {
  return postJson(
    `/api/finance/cash-bank/reconciliations/${recId}/match`,
    payload,
  );
}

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

export function fetchAccountingPeriods(
  branchId?: string | null,
): Promise<ApiResponse<{ data: AccountingPeriodDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: AccountingPeriodDto[] }>(
    `/api/finance/periods${qs}`,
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
    payment_date?: string;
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
