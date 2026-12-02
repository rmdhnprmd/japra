import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

export interface SupplierDto {
  id: string;
  code: string;
  name: string;
  contact_email: string | null;
  phone_number: string | null;
  tax_id_npwp: string | null;
  payment_terms_days: number;
  bank_code: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  bank_change_status: string;
  pending_bank_payload: Record<string, string | null> | null;
  is_sample_data: boolean;
}

export interface PurchaseOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  conversion_to_base: number;
  ordered_qty: number;
  received_qty: number;
  damaged_qty?: number;
  remaining_qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface PurchaseOrderDto {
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
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string | null;
  supplier_email?: string | null;
  supplier_phone?: string | null;
  supplier_npwp?: string | null;
  supplier_payment_terms_days?: number | null;
  po_number: string;
  status: string;
  total_amount: number;
  expected_delivery_date: string | null;
  notes: string | null;
  created_by: string;
  created_by_name: string | null;
  created_by_role_label?: string | null;
  creator_signature?: string | null;
  creator_signed_at?: string | null;
  approved_by_name: string | null;
  approved_by_role_label?: string | null;
  approver_signature?: string | null;
  approved_at?: string | null;
  submitted_at: string | null;
  last_emailed_at?: string | null;
  last_emailed_to?: string | null;
  last_whatsapp_sent_at?: string | null;
  last_whatsapp_sent_to?: string | null;
  created_at: string | null;
  lines: PurchaseOrderLineDto[];
}

export interface GrnLineDto {
  id: string;
  purchase_order_line_id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  received_qty: number;
  damaged_qty: number;
  unit_cost: number;
  line_total: number;
}

export interface GoodsReceivedNoteDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  purchase_order_id: string;
  po_number: string | null;
  supplier_name: string | null;
  grn_number: string;
  vendor_delivery_no: string | null;
  status: string;
  notes: string | null;
  received_by_name: string | null;
  received_at: string | null;
  reversed_by_name?: string | null;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  lines: GrnLineDto[];
}

export interface SupplierBillLineDto {
  id: string;
  purchase_order_line_id?: string | null;
  product_id?: string | null;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface SupplierBillDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  supplier_id: string;
  supplier_name: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  bill_number: string;
  vendor_invoice_no: string | null;
  tax_invoice_no: string | null;
  attachment_key: string | null;
  status: string;
  total_amount: number;
  paid_amount: number;
  due_date: string | null;
  notes: string | null;
  created_by_name: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  paid_by_name?: string | null;
  paid_at?: string | null;
  last_payment_reference?: string | null;
  submitted_at: string | null;
  created_at: string | null;
  lines: SupplierBillLineDto[];
}

export interface PurchaseOrderDetailDto extends PurchaseOrderDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface GrnDetailDto extends GoodsReceivedNoteDto {
  trace: DocumentTraceDto;
}

export interface SupplierBillDetailDto extends SupplierBillDto {
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}
