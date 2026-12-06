import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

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
  | "REJECTED"
  | "CANCELLED";

export type ReturnCondition = "AVAILABLE" | "DAMAGED_QUARANTINE" | "PRICE_ADJUSTMENT";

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
  product_id?: string | null;
  sku?: string | null;
  product_name?: string | null;
  uom_name?: string | null;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface SalesInvoiceDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  brand_name?: string | null;
  legal_name?: string | null;
  show_legal_subtitle?: boolean;
  logo_data_url?: string | null;
  sales_order_id: string | null;
  delivery_order_id?: string | null;
  so_number: string | null;
  customer_id: string;
  customer_code?: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_avatar_data_url?: string | null;
  customer_address?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_npwp?: string | null;
  invoice_number: string;
  tax_invoice_no: string | null;
  status: SalesInvoiceStatus;
  total_amount: number;
  paid_amount: number;
  credited_amount: number;
  remaining_balance: number;
  due_date: string | null;
  notes?: string | null;
  ar_payment_reference: string | null;
  ar_verified_by_name: string | null;
  ar_verified_at: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
  created_at: string | null;
  lines: SalesInvoiceLineDto[];
}

export interface SalesInvoiceDetailDto extends SalesInvoiceDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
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
  branch_code?: string | null;
  branch_name: string | null;
  sales_invoice_id: string;
  invoice_number: string | null;
  customer_id?: string | null;
  customer_code?: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_avatar_data_url?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  cn_number: string;
  status: CreditNoteStatus;
  total_amount: number;
  reason: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
  approved_by_name: string | null;
  return_received_by_name?: string | null;
  return_received_at: string | null;
  posted_by_name?: string | null;
  posted_at: string | null;
  created_at: string | null;
  lines: CreditNoteLineDto[];
}

export interface CreditNoteDetailDto extends CreditNoteDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}
