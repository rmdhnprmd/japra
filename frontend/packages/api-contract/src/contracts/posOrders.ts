import type { PosOrderType, PosPaymentMethod, PosShiftStatus } from "./pos";

export interface PosShiftEventDto {
  id: string;
  event_type: string;
  amount: number;
  notes: string | null;
  created_at: string | null;
}

export interface PosShiftChannelBreakdownDto {
  pos_payment_channel_id: string | null;
  channel_code: string | null;
  channel_name: string;
  bank_name: string | null;
  payment_method: string;
  card_type: string | null;
  tx_count: number;
  gross_amount: number;
  mdr_amount: number;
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
  channel_breakdown?: PosShiftChannelBreakdownDto[];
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

export interface PosOrderPaymentDto {
  id?: string;
  pos_payment_channel_id?: string | null;
  channel_code?: string | null;
  channel_name?: string | null;
  bank_name?: string | null;
  payment_method: Exclude<PosPaymentMethod, "SPLIT">;
  card_type?: string | null;
  amount: number;
  tendered_amount?: number | null;
  change_amount?: number;
  mdr_rate_pct?: number;
  mdr_amount?: number;
  approval_code?: string | null;
  rrn?: string | null;
  last4?: string | null;
  reference_code?: string | null;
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
  customer_id?: string | null;
  customer_name?: string | null;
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
  voucher_code?: string | null;
  voucher_discount_amount?: number;
  loyalty_points_redeemed?: number;
  loyalty_redeem_amount?: number;
  loyalty_points_earned?: number;
  transaction_timestamp: string | null;
  is_offline_origin?: boolean;
  is_voided: boolean;
  void_reason?: string | null;
  refund_count?: number;
  payments?: PosOrderPaymentDto[];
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
