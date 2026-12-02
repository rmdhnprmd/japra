import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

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
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  customer_npwp?: string | null;
  customer_payment_terms_days?: number | null;
  quotation_number: string;
  status: SalesQuotationStatus;
  valid_until: string | null;
  total_amount: number;
  notes: string | null;
  rejection_reason: string | null;
  converted_sales_order_id: string | null;
  created_by_name: string | null;
  created_by_role_label?: string | null;
  creator_signature?: string | null;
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
  sales_quotation_id?: string | null;
  quotation_number?: string | null;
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

export interface SalesOrderDetailDto extends SalesOrderDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export * from "./salesFulfillment";
