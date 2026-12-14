import type {
  ApBillDetailDto,
  ApBillDto,
  CashBankAccountDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  createIdempotencyKey,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postJson,
  type PdfBlobResult,
} from "../helpers";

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

export function fetchApBillDetail(
  billId: string,
): Promise<
  ApiResponse<{
    data: ApBillDetailDto;
    cash_bank_accounts: CashBankAccountDto[];
  }>
> {
  return apiRequest<{
    data: ApBillDetailDto;
    cash_bank_accounts: CashBankAccountDto[];
  }>(`/api/finance/ap/${billId}`, { method: "GET" });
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
    payment_proof?: File | null;
  },
): Promise<ApiResponse<{ data: ApBillDto; sod_path: string }>> {
  if (payload.payment_proof) {
    const form = new FormData();
    if (payload.amount !== undefined) {
      form.append("amount", String(payload.amount));
    }
    form.append("cash_bank_account_id", payload.cash_bank_account_id);
    if (payload.payment_date) {
      form.append("payment_date", payload.payment_date);
    }
    form.append("transfer_reference", payload.transfer_reference);
    if (payload.notes) {
      form.append("notes", payload.notes);
    }
    form.append("payment_proof", payload.payment_proof);
    const headers = new Headers();
    headers.set("Idempotency-Key", createIdempotencyKey());
    return apiRequest<{ data: ApBillDto; sod_path: string }>(
      `/api/finance/ap/${billId}/pay`,
      { method: "POST", headers, body: form },
    );
  }
  return postJson(`/api/finance/ap/${billId}/pay`, {
    amount: payload.amount,
    cash_bank_account_id: payload.cash_bank_account_id,
    payment_date: payload.payment_date,
    transfer_reference: payload.transfer_reference,
    notes: payload.notes,
  });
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

export async function downloadApBillsCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
  } = {},
  filename = "ap-bills.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/ap/export${qs}`,
    filename,
    "Failed to export AP Bills CSV.",
  );
}

export function fetchApBillPdfBlob(
  billId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/finance/ap/${billId}/pdf`,
    "Failed to load AP Payment Voucher PDF.",
    signal,
  );
}

export async function downloadApBillPdf(
  billId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/finance/ap/${billId}/pdf`,
    filename,
    "Failed to download AP Payment Voucher PDF.",
  );
}
