import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

export type SalesQuotationStatus =
  | "DRAFT"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "CONVERTED"
  | "CANCELLED";

export type SalesOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "CONFIRMED"
  | "PARTIALLY_DELIVERED"
  | "DELIVERED"
  | "INVOICED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

export interface CustomerDto {
  id: string;
  code: string;
  name: string;
  customer_group_id?: string | null;
  customer_group_code?: string | null;
  customer_group_name?: string | null;
  pic_name: string | null;
  location_name: string | null;
  avatar_data_url: string | null;
  contact_email: string | null;
  phone_number: string | null;
  tax_id_npwp: string | null;
  payment_terms_days: number;
  credit_limit: number;
  open_ar_balance: number;
  available_credit: number;
  customer_credit_balance?: number;
  reserved_credit_balance?: number;
  address: string | null;
  pending_credit_limit: number | null;
  credit_limit_change_status: string;
  is_sample_data: boolean;
  deleted_at?: string | null;
}

export interface CustomerDetailSummaryDto {
  quotations_count: number;
  orders_count: number;
  invoices_count: number;
  open_invoices_count: number;
  total_invoiced_amount: number;
  total_paid_amount: number;
}

export interface CustomerRecentOrderDto {
  id: string;
  so_number: string;
  status: SalesOrderStatus;
  payment_terms_type: "CASH" | "CREDIT";
  total_amount: number;
  branch_name: string | null;
  created_at: string | null;
}

export interface CustomerRecentInvoiceDto {
  id: string;
  invoice_number: string;
  status: string;
  total_amount: number;
  paid_amount: number;
  credited_amount: number;
  due_date: string | null;
  created_at: string | null;
}

export interface CustomerRecentQuotationDto {
  id: string;
  quotation_number: string;
  status: SalesQuotationStatus;
  total_amount: number;
  valid_until: string | null;
  created_at: string | null;
}

export type CustomerReceiptType =
  | "INVOICE_PAYMENT"
  | "MULTI_INVOICE"
  | "CUSTOMER_DEPOSIT";

export interface CustomerCreditSourceDto {
  source_type: "AR_RECEIPT" | "CREDIT_NOTE";
  source_id: string;
  source_number: string;
  receipt_type?: CustomerReceiptType | null;
  sales_order_id?: string | null;
  so_number?: string | null;
  branch_id: string;
  branch_name: string | null;
  date: string | null;
  original_credit_amount: number;
  remaining_amount: number;
}

export interface CustomerCreditApplicationDto {
  id: string;
  application_number: string;
  sales_invoice_id: string;
  invoice_number: string;
  branch_id: string;
  branch_name: string | null;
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

export interface CustomerRefundDto {
  id: string;
  refund_number: string;
  branch_id: string;
  branch_name: string | null;
  cash_bank_account_id: string;
  cash_bank_account_name: string | null;
  amount: number;
  refund_date: string | null;
  transfer_reference: string | null;
  has_payment_proof?: boolean;
  reason: string;
  notes: string | null;
  status: "PENDING_APPROVAL" | "POSTED" | "REJECTED" | "CANCELLED" | string;
  approval_item_id: string | null;
  journal_entry_id: string | null;
  requested_by_name: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  posted_at: string | null;
  rejection_reason: string | null;
  created_at: string | null;
}

export interface CustomerOpenInvoiceForCreditDto {
  id: string;
  invoice_number: string;
  so_number?: string | null;
  status: string;
  branch_id: string;
  branch_name: string | null;
  total_amount: number;
  remaining_balance: number;
  due_date: string | null;
}

export interface CustomerReceiptAllocationDto {
  id: string;
  sales_invoice_id: string;
  invoice_number: string;
  invoice_status: string | null;
  invoice_total: number | null;
  invoice_remaining_balance: number | null;
  due_date: string | null;
  allocated_amount: number;
  allocated_at: string | null;
}

export interface CustomerReceiptCreditApplicationDto {
  id: string;
  application_number: string;
  sales_invoice_id: string;
  invoice_number: string;
  applied_amount: number;
  application_date: string | null;
  applied_by_name: string | null;
  applied_at: string | null;
  journal_entry_id: string | null;
  notes: string | null;
}

export interface CustomerReceiptDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_avatar_data_url?: string | null;
  sales_order_id: string | null;
  so_number: string | null;
  receipt_number: string;
  receipt_type: CustomerReceiptType;
  status: string;
  cash_bank_account_id: string | null;
  cash_bank_account_name: string | null;
  payment_date: string | null;
  transfer_reference: string;
  has_payment_proof?: boolean;
  received_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  realized_fx_gain_loss?: number;
  allocated_amount: number;
  refunded_amount: number;
  unallocated_amount: number;
  pph_withheld_amount?: number;
  pph_tax_category?: "PPH_23" | "PPH_4_2" | null;
  pph_tax_rate?: number | null;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  withholding_tax_certificate_id?: string | null;
  journal_entry_id: string | null;
  approval_item_id: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  notes: string | null;
  created_at: string | null;
  allocations_count?: number;
  invoice_numbers?: string[];
}

export interface CustomerReceiptDetailDto extends CustomerReceiptDto {
  journal_number?: string | null;
  sales_order_status?: string | null;
  sales_order_total?: number | null;
  allocations: CustomerReceiptAllocationDto[];
  credit_applications: CustomerReceiptCreditApplicationDto[];
}

export interface CustomerReceiptContextOpenInvoiceDto {
  id: string;
  invoice_number: string;
  so_number: string | null;
  status: string;
  branch_id: string;
  total_amount: number;
  paid_amount: number;
  credited_amount: number;
  remaining_balance: number;
  due_date: string | null;
  created_by: string | null;
}

export interface CustomerReceiptContextOrderDto {
  id: string;
  so_number: string;
  status: SalesOrderStatus;
  payment_terms_type: "CASH" | "CREDIT";
  total_amount: number;
  created_at: string | null;
}

export interface CustomerReceiptContextDto {
  branch_id: string;
  customer_id: string;
  available_credit_balance: number;
  open_invoices: CustomerReceiptContextOpenInvoiceDto[];
  active_sales_orders: CustomerReceiptContextOrderDto[];
}

export interface CustomerCreditLedgerDto {
  gross_credit_balance: number;
  reserved_refund_balance: number;
  available_credit_balance: number;
  sources: CustomerCreditSourceDto[];
  applications: CustomerCreditApplicationDto[];
  refunds: CustomerRefundDto[];
  open_invoices: CustomerOpenInvoiceForCreditDto[];
}

export interface CustomerDetailDto extends CustomerDto {
  created_at: string | null;
  updated_at: string | null;
  summary: CustomerDetailSummaryDto;
  recent_orders: CustomerRecentOrderDto[];
  recent_invoices: CustomerRecentInvoiceDto[];
  recent_quotations: CustomerRecentQuotationDto[];
  credit_ledger?: CustomerCreditLedgerDto;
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
  branch_code?: string | null;
  branch_name: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  brand_name?: string | null;
  legal_name?: string | null;
  show_legal_subtitle?: boolean;
  logo_data_url?: string | null;
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_avatar_data_url?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  customer_npwp?: string | null;
  customer_payment_terms_days?: number | null;
  quotation_number: string;
  status: SalesQuotationStatus;
  valid_until: string | null;
  total_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  notes: string | null;
  rejection_reason: string | null;
  converted_sales_order_id: string | null;
  created_by?: string | null;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
  created_by_role_label?: string | null;
  creator_signature?: string | null;
  creator_signed_at?: string | null;
  sent_at: string | null;
  last_emailed_at?: string | null;
  last_emailed_to?: string | null;
  last_whatsapp_sent_at?: string | null;
  last_whatsapp_sent_to?: string | null;
  created_at: string | null;
  lines: SalesQuotationLineDto[];
}

export interface SalesQuotationDetailDto extends SalesQuotationDto {
  trace: DocumentTraceDto;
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
  invoiced_qty?: number;
  remaining_qty: number;
  remaining_to_invoice_qty?: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  line_total: number;
}

export interface SalesOrderDto {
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
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  customer_pic_name?: string | null;
  customer_location_name?: string | null;
  customer_avatar_data_url?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  customer_npwp?: string | null;
  customer_payment_terms_days?: number | null;
  customer_credit_limit: number;
  sales_quotation_id?: string | null;
  quotation_number?: string | null;
  so_number: string;
  status: SalesOrderStatus;
  payment_terms_type: "CASH" | "CREDIT";
  discount_amount: number;
  has_special_discount: boolean;
  total_amount: number;
  invoiced_total?: number;
  remaining_invoicable_amount?: number;
  invoiced_progress_percent?: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
  created_by_role_label?: string | null;
  creator_signature?: string | null;
  creator_signed_at?: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_by_role_label?: string | null;
  approver_signature?: string | null;
  approved_at?: string | null;
  submitted_at: string | null;
  confirmed_at: string | null;
  created_at: string | null;
  lines: SalesOrderLineDto[];
}

export interface SalesOrderDetailDto extends SalesOrderDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export * from "./salesFulfillment";
export * from "./salesPricingAndTax";
