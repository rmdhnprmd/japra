import type {
  CrmVoucherValidationResult,
  PosCrmCustomerDto,
  PosOrderDto,
  PosRefundDto,
  PosReturnCondition,
  PosShiftDto,
} from "@japra/api-contract";
import { posApiRequest, type PosCredentials } from "./posApiCore";

export function openPosShiftOnline(
  creds: PosCredentials,
  payload: {
    client_generated_uuid: string;
    opening_cash_float: number;
    is_cover_shift?: boolean;
    cover_shift_reason?: string;
    opened_at?: string;
  },
) {
  return posApiRequest<{ data: PosShiftDto; error?: string; message?: string }>(
    "/api/pos/shifts/open",
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function recordCashMovementOnline(
  creds: PosCredentials,
  shiftId: string,
  payload: { event_type: "CASH_IN" | "CASH_OUT"; amount: number; notes: string; client_generated_uuid?: string },
) {
  return posApiRequest<{ data: Record<string, unknown> }>(
    `/api/pos/shifts/${shiftId}/cash-movement`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function closePosShiftOnline(
  creds: PosCredentials,
  shiftId: string,
  payload: { actual_closing_cash: number; variance_resolution?: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE"; notes?: string },
) {
  return posApiRequest<{ data: PosShiftDto; approval_item_id: string | null; error?: string; message?: string; user_message?: string }>(
    `/api/pos/shifts/${shiftId}/close`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function voidSameShiftOrderOnline(
  creds: PosCredentials,
  orderId: string,
  payload: { manager_pin: string; reason: string; client_generated_uuid?: string },
) {
  return posApiRequest<{ data: Record<string, unknown>; error?: string; message?: string; user_message?: string }>(
    `/api/pos/orders/${orderId}/void`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function submitCrossShiftRefundOnline(
  creds: PosCredentials,
  payload: {
    pos_order_id: string;
    refund_method: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
    reason: string;
    lines: Array<{ pos_order_line_id: string; qty: number; return_condition: PosReturnCondition }>;
  },
) {
  return posApiRequest<{ data: PosRefundDto; approval_item_id: string; error?: string; message?: string; user_message?: string }>(
    "/api/pos/refunds",
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function fetchPosOrdersOnline(creds: PosCredentials, params?: { pos_shift_id?: string; search?: string }) {
  const sp = new URLSearchParams();
  if (params?.pos_shift_id) sp.set("pos_shift_id", params.pos_shift_id);
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return posApiRequest<{ data: PosOrderDto[] }>(`/api/pos/orders${qs}`, { method: "GET" }, creds);
}

export function lookupPosCrmCustomers(creds: PosCredentials, query: string) {
  return posApiRequest<{ data: PosCrmCustomerDto[]; error?: string; user_message?: string }>(
    `/api/pos/crm/customers?q=${encodeURIComponent(query)}`,
    { method: "GET" },
    creds,
  );
}

export function validatePosVoucherOnline(
  creds: PosCredentials,
  payload: { code: string; order_amount: number; customer_id?: string | null },
) {
  return posApiRequest<{
    validation?: CrmVoucherValidationResult;
    error?: string;
    message?: string;
    user_message?: string;
  }>("/api/crm/vouchers/validate", { method: "POST", body: JSON.stringify(payload) }, creds);
}
