import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

export type SalesInvoiceDbStatus =
  | "DRAFT"
  | "ISSUED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "VOIDED";

export type SalesInvoiceDisplayStatus = SalesInvoiceDbStatus | "OVERDUE";

/**
 * Persisted DB `sales_invoices.status` values are restricted to `SalesInvoiceDbStatus`.
 * `"OVERDUE"` is a computed UI/print display state (`isSalesInvoiceOverdue`), retained here
 * until remaining detail/list/print checks migrate off `status === "OVERDUE"`.
 */
export type SalesInvoiceStatus = SalesInvoiceDisplayStatus;

export type CreditNoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "POSTED"
  | "REJECTED"
  | "CANCELLED";

export type ReturnCondition = "AVAILABLE" | "DAMAGED_QUARANTINE" | "PRICE_ADJUSTMENT";

export type SalesInvoiceMode = "FULL" | "DO_BASED" | "PROGRESS_TERMIN";

export interface DeliveryOrderLineDto {
  id: string;
  sales_order_line_id?: string | null;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  batch_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
  bin_id?: string | null;
  bin_code?: string | null;
  batch_allocations?: Array<{
    batch_id: string;
    batch_number?: string | null;
    bin_id?: string | null;
    qty: number;
  }>;
  requested_qty: number;
  dispatched_qty: number;
  backorder_qty: number;
  invoiced_qty?: number;
  remaining_to_invoice_qty?: number;
  unit_cost_snapshot: number;
}

export interface DeliveryOrderDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  sales_order_id: string;
  so_number: string | null;
  customer_id?: string | null;
  customer_code?: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  customer_avatar_data_url?: string | null;
  do_number: string;
  status: "DISPATCHED" | "PARTIAL_ON_HOLD" | "DRAFT" | "CANCELLED" | string;
  courier_name: string | null;
  tracking_number: string | null;
  notes: string | null;
  dispatched_by_name: string | null;
  dispatched_by_avatar_data_url?: string | null;
  dispatched_at: string | null;
  created_at: string | null;
  lines: DeliveryOrderLineDto[];
}

export interface DeliveryOrderDetailDto extends DeliveryOrderDto {
  trace: DocumentTraceDto;
}

export interface SalesInvoiceLineDto {
  id: string;
  sales_order_line_id?: string | null;
  delivery_order_line_id?: string | null;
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
  nsfp_allocation_id?: string | null;
  tax_invoice_date?: string | null;
  tax_transaction_code?: string | null;
  invoice_mode?: SalesInvoiceMode;
  progress_percent?: number | null;
  progress_label?: string | null;
  status: SalesInvoiceStatus;
  total_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  paid_amount: number;
  credited_amount: number;
  remaining_balance: number;
  creditable_balance: number;
  pending_credit_notes_amount?: number;
  pending_credit_notes_count?: number;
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

export interface SalesInvoiceArReceiptDto {
  id: string;
  receipt_number: string;
  receipt_type?: string;
  payment_date: string | null;
  transfer_reference: string;
  has_payment_proof?: boolean;
  cash_bank_account_id: string | null;
  cash_bank_account_name: string | null;
  received_amount: number;
  allocated_amount: number;
  unallocated_amount: number;
  verified_by_name: string | null;
  verified_at: string | null;
  notes: string | null;
}

export interface SalesInvoiceCreditNoteSummaryDto {
  id: string;
  cn_number: string;
  status: CreditNoteStatus;
  total_amount: number;
  ar_credited_amount: number;
  credit_liability_amount: number;
  created_at: string | null;
}

export interface SalesInvoiceCreditApplicationDto {
  id: string;
  application_number: string;
  source_type: "AR_RECEIPT" | "CREDIT_NOTE";
  source_id: string;
  source_number: string;
  applied_amount: number;
  application_date: string | null;
  applied_by_name: string | null;
  applied_at: string | null;
  journal_entry_id: string | null;
  notes: string | null;
}

export interface SalesInvoiceDetailDto extends SalesInvoiceDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
  ar_receipts?: SalesInvoiceArReceiptDto[];
  credit_notes?: SalesInvoiceCreditNoteSummaryDto[];
  customer_credit_generated?: number;
  credit_applications?: SalesInvoiceCreditApplicationDto[];
  customer_available_credit?: number;
}

export interface SalesInvoiceArRecentReferenceDto {
  reference: string;
  invoice_count: number;
  total_paid: number;
  invoice_numbers: string[];
  last_verified_at: string | null;
  cash_bank_account_id: string | null;
}

export interface SalesInvoiceArReferenceMatchDto {
  invoice_id: string;
  invoice_number: string;
  customer_id: string | null;
  customer_name: string;
  same_customer: boolean;
  paid_amount: number;
  ar_verified_at: string | null;
}

export interface SalesInvoiceArReferenceContextDto {
  recent_customer_references: SalesInvoiceArRecentReferenceDto[];
  reference_matches: SalesInvoiceArReferenceMatchDto[];
}

export interface SalesInvoiceArEscalationResponseDto {
  data: {
    approval_item_id: string;
    status: "ESCALATED";
  };
  approval_item_id: string;
  status: "ESCALATED";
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
  customer_address?: string | null;
  customer_npwp?: string | null;
  cn_number: string;
  status: CreditNoteStatus;
  total_amount: number;
  ar_credited_amount?: number;
  credit_liability_amount?: number;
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
