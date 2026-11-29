import type { PosOrderType, PosPaymentMethod, PosShiftStatus } from "./pos";

export interface PosShiftEventDto {
  id: string;
  event_type: string;
  amount: number;
  notes: string | null;
  created_at: string | null;
}

export interface PosShiftDto {
  id: string;
  branch_id?: string;
  branch_name?: string | null;
  device_id?: string;
  device_name?: string | null;
  shift_number: string;
  client_generated_uuid?: string;
  cashier_user_id: string;
  cashier_name: string | null;
  is_cover_shift: boolean;
  cover_shift_reason: string | null;
  cover_shift_expires_at: string | null;
  status: PosShiftStatus;
  opening_cash_float: number;
  expected_closing_cash?: number;
  actual_closing_cash?: number | null;
  closing_cash_variance?: number | null;
  variance_resolution?: string | null;
  opened_at: string | null;
  closed_at?: string | null;
  closed_by_name?: string | null;
  events?: PosShiftEventDto[];
}

export interface PosOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  qty: number;
  unit_price_snapshot: number;
  tax_rate_snapshot?: number;
  discount_amount?: number;
  line_total: number;
  note?: string | null;
}

export interface PosOrderDto {
  id: string;
  branch_id?: string;
  branch_name?: string | null;
  pos_shift_id?: string;
  shift_number?: string | null;
  shift_status?: PosShiftStatus | null;
  device_id?: string;
  cashier_user_id?: string;
  cashier_name?: string | null;
  client_generated_uuid: string;
  receipt_number: string;
  payment_method: PosPaymentMethod;
  order_type?: PosOrderType;
  order_label?: string | null;
  subtotal_amount: number;
  discount_amount: number;
  tax_amount: number;
  service_charge_amount: number;
  total_amount: number;
  transaction_timestamp: string | null;
  is_offline_origin?: boolean;
  is_voided: boolean;
  void_reason?: string | null;
  refund_count?: number;
  lines: PosOrderLineDto[];
}

export interface PosQrisIntentDto {
  intent_id: string;
  payment_transaction_id: string;
  xendit_id: string;
  xendit_external_id: string;
  status: "PENDING" | "SETTLED" | "EXPIRED" | "FAILED" | "REFUNDED";
  gross_amount: number;
  fee_amount: number;
  net_amount: number;
  qr_string: string | null;
  expires_at: string | null;
  paid_at: string | null;
  pos_order_id: string | null;
  receipt_number: string | null;
  conflict_detected: boolean;
}

export interface PosRefundDto {
  id: string;
  refund_number: string;
  pos_order_id: string;
  stock_condition: string;
  refund_method: string;
  refund_amount: number;
  tax_reversal_amount: number;
  status: string;
  reason: string;
  created_at: string;
  order?: { id: string; receipt_number: string; payment_method: string } | null;
  requester?: { id: string; full_name: string } | null;
}
