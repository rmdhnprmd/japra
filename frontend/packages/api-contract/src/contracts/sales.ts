export type SalesQuotationStatus =
  | "DRAFT"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "CONVERTED";

export type SalesOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "CONFIRMED"
  | "PARTIALLY_DELIVERED"
  | "DELIVERED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

export type SalesInvoiceStatus =
  | "DRAFT"
  | "ISSUED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "VOIDED";

export type CreditNoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "POSTED"
  | "REJECTED";

export type ReturnCondition = "AVAILABLE" | "DAMAGED_QUARANTINE" | "PRICE_ADJUSTMENT";

export interface CustomerDto {
  id: string;
  code: string;
  name: string;
  contact_email: string | null;
  phone_number: string | null;
  tax_id_npwp: string | null;
  payment_terms_days: number;
  credit_limit: number;
  open_ar_balance: number;
  available_credit: number;
  address: string | null;
  pending_credit_limit: number | null;
  credit_limit_change_status: string;
  is_sample_data: boolean;
}

export interface SalesQuotationLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  conversion_to_base: number;
  qty: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  line_total: number;
}

export interface SalesQuotationDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  quotation_number: string;
  status: SalesQuotationStatus;
  valid_until: string | null;
  total_amount: number;
  notes: string | null;
  rejection_reason: string | null;
  converted_sales_order_id: string | null;
  created_by_name: string | null;
  sent_at: string | null;
  created_at: string | null;
  lines: SalesQuotationLineDto[];
}

export interface SalesOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  conversion_to_base: number;
  ordered_qty: number;
  delivered_qty: number;
  remaining_qty: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  line_total: number;
}

export interface SalesOrderDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  customer_credit_limit: number;
  so_number: string;
  status: SalesOrderStatus;
  payment_terms_type: "CASH" | "CREDIT";
  discount_amount: number;
  has_special_discount: boolean;
  total_amount: number;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  submitted_at: string | null;
  confirmed_at: string | null;
  created_at: string | null;
  lines: SalesOrderLineDto[];
}

export interface DeliveryOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  requested_qty: number;
  dispatched_qty: number;
  backorder_qty: number;
  unit_cost_snapshot: number;
}

export interface DeliveryOrderDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  sales_order_id: string;
  so_number: string | null;
  customer_name: string | null;
  do_number: string;
  status: "DISPATCHED" | "PARTIAL_ON_HOLD" | "DRAFT" | "CANCELLED" | string;
  courier_name: string | null;
  tracking_number: string | null;
  notes: string | null;
  dispatched_by_name: string | null;
  dispatched_at: string | null;
  created_at: string | null;
  lines: DeliveryOrderLineDto[];
}

export interface SalesInvoiceLineDto {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface SalesInvoiceDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  sales_order_id: string | null;
  so_number: string | null;
  customer_id: string;
  customer_name: string | null;
  invoice_number: string;
  tax_invoice_no: string | null;
  status: SalesInvoiceStatus;
  total_amount: number;
  paid_amount: number;
  credited_amount: number;
  remaining_balance: number;
  due_date: string | null;
  ar_payment_reference: string | null;
  ar_verified_by_name: string | null;
  ar_verified_at: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string | null;
  lines: SalesInvoiceLineDto[];
}

export interface CreditNoteLineDto {
  id: string;
  product_id: string | null;
  sku: string | null;
  product_name: string | null;
  return_condition: ReturnCondition;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface CreditNoteDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  sales_invoice_id: string;
  invoice_number: string | null;
  customer_name: string | null;
  cn_number: string;
  status: CreditNoteStatus;
  total_amount: number;
  reason: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  approved_by_name: string | null;
  return_received_at: string | null;
  posted_at: string | null;
  created_at: string | null;
  lines: CreditNoteLineDto[];
}

