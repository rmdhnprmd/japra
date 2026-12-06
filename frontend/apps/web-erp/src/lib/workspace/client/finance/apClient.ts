import type {
  ApBillDetailDto,
  ApBillDto,
  CashBankAccountDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "../helpers";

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
