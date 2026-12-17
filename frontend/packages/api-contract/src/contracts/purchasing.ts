import type { ApprovalTimelineEntryDto } from "./approvals";
import type { DocumentTraceDto } from "./common";

export interface SupplierDto {
  id: string;
  code: string;
  name: string;
  avatar_data_url: string | null;
  pic_name: string | null;
  contact_email: string | null;
  phone_number: string | null;
  tax_id_npwp: string | null;
  address: string | null;
  payment_terms_days: number;
  bank_code: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  bank_change_status: string;
  pending_bank_payload: Record<string, string | null> | null;
  is_sample_data: boolean;
  available_credit_balance?: number;
  deleted_at?: string | null;
}

export interface SupplierDetailSummaryDto {
  orders_count: number;
  grns_count: number;
  bills_count: number;
  open_bills_count: number;
  total_billed_amount: number;
  total_paid_amount: number;
  open_ap_balance: number;
  available_credit_balance?: number;
}

export interface SupplierRecentOrderDto {
  id: string;
  po_number: string;
  purchase_requisition_id?: string | null;
  pr_number?: string | null;
  purchase_rfq_id?: string | null;
  rfq_number?: string | null;
  project_id?: string | null;
  status: string;
  total_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  expected_delivery_date: string | null;
  branch_name: string | null;
  created_at: string | null;
}

export interface SupplierRecentBillDto {
  id: string;
  bill_number: string;
  vendor_invoice_no: string | null;
  po_number: string | null;
  status: string;
  total_amount: number;
  paid_amount: number;
  debited_amount?: number;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: PurchasingWithholdingCategory | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number;
  pph_withheld_amount?: number;
  net_payable_amount?: number;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  withholding_tax_certificate_id?: string | null;
  open_amount?: number;
  due_date: string | null;
  created_at: string | null;
}

export interface SupplierRecentGrnDto {
  id: string;
  grn_number: string;
  vendor_delivery_no: string | null;
  po_number: string | null;
  status: string;
  branch_name: string | null;
  received_at: string | null;
}

export interface SupplierDetailDto extends SupplierDto {
  created_at: string | null;
  updated_at: string | null;
  summary: SupplierDetailSummaryDto;
  recent_orders: SupplierRecentOrderDto[];
  recent_bills: SupplierRecentBillDto[];
  recent_grns: SupplierRecentGrnDto[];
}

export interface PurchaseOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  project_id?: string | null;
  line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX" | string;
  is_asset_capex?: boolean;
  capex_asset_coa_code?: string | null;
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
  supplier_pic_name?: string | null;
  supplier_avatar_data_url?: string | null;
  supplier_email?: string | null;
  supplier_phone?: string | null;
  supplier_npwp?: string | null;
  supplier_payment_terms_days?: number | null;
  po_number: string;
  purchase_requisition_id?: string | null;
  pr_number?: string | null;
  purchase_rfq_id?: string | null;
  rfq_number?: string | null;
  project_id?: string | null;
  status: string;
  total_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  expected_delivery_date: string | null;
  notes: string | null;
  created_by: string;
  created_by_name: string | null;
  created_by_phone?: string | null;
  created_by_avatar_data_url?: string | null;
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
  project_id?: string | null;
  line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX" | string;
  is_asset_capex?: boolean;
  capex_asset_coa_code?: string | null;
  uom_name: string;
  batch_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
  bin_id?: string | null;
  bin_code?: string | null;
  bin_name?: string | null;
  received_qty: number;
  damaged_qty: number;
  unit_cost: number;
  line_total: number;
}

export interface GoodsReceivedNoteDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  purchase_order_id: string;
  po_number: string | null;
  supplier_id?: string | null;
  supplier_code?: string | null;
  supplier_name: string | null;
  supplier_pic_name?: string | null;
  supplier_avatar_data_url?: string | null;
  grn_number: string;
  vendor_delivery_no: string | null;
  status: string;
  notes: string | null;
  received_by_name: string | null;
  received_by_avatar_data_url?: string | null;
  received_at: string | null;
  reversed_by_name?: string | null;
  reversed_by_avatar_data_url?: string | null;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  lines: GrnLineDto[];
}

export interface SupplierBillLineDto {
  id: string;
  purchase_order_line_id?: string | null;
  product_id?: string | null;
  project_id?: string | null;
  line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX" | string;
  is_asset_capex?: boolean;
  capex_asset_coa_code?: string | null;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface SupplierBillDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  supplier_id: string;
  supplier_code?: string | null;
  supplier_name: string | null;
  supplier_pic_name?: string | null;
  supplier_payment_terms_days?: number | null;
  supplier_avatar_data_url?: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  bill_number: string;
  vendor_invoice_no: string | null;
  tax_invoice_no: string | null;
  is_vat_creditable?: boolean;
  attachment_key: string | null;
  status: string;
  total_amount: number;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  paid_amount: number;
  debited_amount?: number;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: PurchasingWithholdingCategory | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number;
  pph_withheld_amount?: number;
  net_payable_amount?: number;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  withholding_tax_certificate_id?: string | null;
  open_amount?: number;
  due_date: string | null;
  notes: string | null;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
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
  capex_lines_count?: number;
  capitalized_assets_count?: number;
  capitalized_assets?: Array<{
    id: string;
    supplier_bill_line_id: string | null;
    asset_code: string;
    asset_tag: string;
    name: string;
    status: string;
    acquisition_cost: number;
  }>;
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

export type DebitNoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "POSTED"
  | "REJECTED"
  | "CANCELLED";

export type DebitNoteReturnType = "PHYSICAL_RETURN" | "PRICE_ADJUSTMENT";

export interface DebitNoteLineDto {
  id: string;
  product_id: string | null;
  sku: string | null;
  product_name: string | null;
  supplier_bill_line_id: string | null;
  description: string;
  uom: string | null;
  conversion_to_base: number;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface DebitNoteDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name: string | null;
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string | null;
  supplier_pic_name?: string | null;
  supplier_avatar_data_url?: string | null;
  supplier_bill_id: string | null;
  bill_number: string | null;
  goods_received_note_id: string | null;
  grn_number: string | null;
  dn_number: string;
  return_type: DebitNoteReturnType;
  reason: string;
  notes: string | null;
  status: DebitNoteStatus;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  ap_debited_amount: number;
  supplier_credit_amount: number;
  supplier_credit_remaining: number;
  inventory_value_removed: number;
  created_by: string;
  created_by_name: string | null;
  created_by_avatar_data_url?: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  return_dispatched_by_name: string | null;
  return_dispatched_at: string | null;
  posted_by_name: string | null;
  posted_at: string | null;
  cancelled_by_name: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string | null;
  lines: DebitNoteLineDto[];
}

export interface DebitNoteDetailDto extends DebitNoteDto {
  trace?: DocumentTraceDto | null;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export type ApPaymentType = "BILL_PAYMENT" | "MULTI_BILL" | "SUPPLIER_DEPOSIT";

export interface ApPaymentAllocationDto {
  id: string;
  supplier_bill_id: string;
  bill_number: string;
  bill_status: string | null;
  bill_total: number | null;
  bill_pph_withheld?: number | null;
  bill_net_payable?: number | null;
  bill_remaining_balance: number | null;
  due_date: string | null;
  allocated_amount: number;
  allocated_at: string | null;
}

export interface ApPaymentCreditApplicationDto {
  id: string;
  application_number: string;
  supplier_bill_id: string;
  bill_number: string;
  applied_amount: number;
  application_date: string | null;
  applied_by_name: string | null;
  applied_at: string | null;
  journal_entry_id: string | null;
  notes: string | null;
}

export interface ApPaymentDto {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string | null;
  supplier_pic_name: string | null;
  supplier_avatar_data_url: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  payment_number: string;
  payment_type: ApPaymentType;
  status: string;
  cash_bank_account_id: string | null;
  cash_bank_account_name: string | null;
  payment_date: string | null;
  transfer_reference: string | null;
  has_payment_proof: boolean;
  paid_amount: number;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: PurchasingWithholdingCategory | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number | null;
  pph_withheld_amount?: number;
  gross_settlement_amount?: number;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  withholding_tax_certificate_id?: string | null;
  currency_code?: string;
  exchange_rate?: number;
  foreign_amount?: number;
  base_amount?: number;
  realized_fx_gain_loss?: number;
  allocated_amount: number;
  unallocated_amount: number;
  journal_entry_id: string | null;
  paid_by_name: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string | null;
  allocations_count?: number;
  bill_numbers?: string[];
}

export interface ApPaymentDetailDto extends ApPaymentDto {
  journal_number: string | null;
  purchase_order_status: string | null;
  purchase_order_total: number | null;
  allocations_count: number;
  allocations: ApPaymentAllocationDto[];
  credit_applications: ApPaymentCreditApplicationDto[];
}

export interface ApPaymentContextOpenBillDto {
  id: string;
  bill_number: string;
  po_number: string | null;
  status: string;
  branch_id: string;
  currency_code?: string;
  exchange_rate?: number;
  subtotal_amount?: number;
  total_amount: number;
  pph_withheld_amount?: number;
  net_payable_amount?: number;
  paid_amount: number;
  debited_amount: number;
  remaining_balance: number;
  due_date: string | null;
  created_by: string | null;
}

export interface ApPaymentContextOrderDto {
  id: string;
  po_number: string;
  purchase_requisition_id?: string | null;
  pr_number?: string | null;
  purchase_rfq_id?: string | null;
  rfq_number?: string | null;
  project_id?: string | null;
  status: string;
  total_amount: number;
  created_at: string | null;
}

export interface ApPaymentSupplierContextDto {
  branch_id: string;
  supplier_id: string;
  supplier_has_npwp?: boolean;
  available_credit_balance: number;
  open_bills: ApPaymentContextOpenBillDto[];
  active_purchase_orders: ApPaymentContextOrderDto[];
}

export interface SupplierCreditSourceDto {
  source_type: "AP_PAYMENT" | "DEBIT_NOTE";
  source_id: string;
  source_number: string;
  payment_type: ApPaymentType | null;
  purchase_order_id: string | null;
  po_number: string | null;
  branch_id: string;
  branch_name: string | null;
  date: string | null;
  original_credit_amount: number;
  remaining_amount: number;
}

export interface SupplierCreditApplicationDto {
  id: string;
  application_number: string;
  supplier_bill_id: string;
  bill_number: string;
  branch_id: string;
  branch_name: string | null;
  source_type: "AP_PAYMENT" | "DEBIT_NOTE";
  source_id: string;
  source_number: string;
  applied_amount: number;
  application_date: string | null;
  applied_by_name: string | null;
  applied_at: string | null;
  journal_entry_id: string | null;
  notes: string | null;
}

export interface SupplierOpenBillForCreditDto {
  id: string;
  bill_number: string;
  po_number: string | null;
  status: string;
  branch_id: string;
  branch_name: string | null;
  total_amount: number;
  remaining_balance: number;
  due_date: string | null;
}

export interface SupplierCreditLedgerDto {
  gross_credit_balance: number;
  available_credit_balance: number;
  sources: SupplierCreditSourceDto[];
  applications: SupplierCreditApplicationDto[];
  open_bills: SupplierOpenBillForCreditDto[];
}

export interface ApplySupplierCreditSliceDto {
  source_type: "AP_PAYMENT" | "DEBIT_NOTE";
  source_id: string;
  source_number: string;
  amount: number;
}

export interface ApplySupplierCreditResultDto {
  data: SupplierBillDto;
  application_number: string;
  applied_amount: number;
  slices: ApplySupplierCreditSliceDto[];
}

export type PurchaseRequisitionStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "CONVERTED"
  | "CANCELLED";

export type PurchaseRequisitionPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export interface PurchaseRequisitionLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  qty_requested: number;
  estimated_unit_price: number;
  estimated_line_total: number;
  preferred_supplier_id: string | null;
  preferred_supplier_code: string | null;
  preferred_supplier_name: string | null;
  notes: string | null;
}

export interface PurchaseRequisitionLinkedRfqDto {
  id: string;
  rfq_number: string;
  title: string;
  status: PurchaseRfqStatus;
  awarded_purchase_order_id: string | null;
}

export interface PurchaseRequisitionLinkedPoDto {
  id: string;
  po_number: string;
  status: string;
  total_amount: number;
  supplier_id: string;
  supplier_name: string | null;
}

export interface PurchaseRequisitionDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  brand_name?: string | null;
  legal_name?: string | null;
  show_legal_subtitle?: boolean;
  logo_data_url?: string | null;
  pr_number: string;
  status: PurchaseRequisitionStatus;
  priority: PurchaseRequisitionPriority;
  needed_by_date: string | null;
  estimated_total: number;
  department_or_cost_center: string | null;
  justification: string | null;
  notes: string | null;
  requested_by: string;
  requested_by_name: string | null;
  requested_by_avatar_data_url?: string | null;
  requested_by_role_label?: string | null;
  requester_signature?: string | null;
  requester_signed_at?: string | null;
  approved_by_name?: string | null;
  approved_by_role_label?: string | null;
  approver_signature?: string | null;
  approved_at?: string | null;
  submitted_at?: string | null;
  converted_at?: string | null;
  created_at: string | null;
  can_edit: boolean;
  can_submit: boolean;
  can_cancel: boolean;
  can_convert_to_po: boolean;
  lines: PurchaseRequisitionLineDto[];
  rfqs: PurchaseRequisitionLinkedRfqDto[];
  purchase_orders: PurchaseRequisitionLinkedPoDto[];
}

export interface PurchaseRequisitionDetailDto extends PurchaseRequisitionDto {
  trace?: DocumentTraceDto | null;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface PurchaseRequisitionIndexSummaryDto {
  total_count: number;
  draft_count: number;
  pending_approval_count: number;
  approved_count: number;
  open_estimated_total: number;
}

export type PurchaseRfqStatus =
  | "DRAFT"
  | "OPEN"
  | "EVALUATING"
  | "AWARDED"
  | "CANCELLED";

export type RfqVendorQuoteStatus =
  | "INVITED"
  | "QUOTED"
  | "DECLINED"
  | "AWARDED";

export interface PurchaseRfqLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  qty_requested: number;
  target_unit_price: number | null;
  notes: string | null;
}

export interface PurchaseRfqVendorLineQuoteDto {
  id: string;
  rfq_line_id: string;
  quoted_unit_price: number;
  quoted_line_total: number;
  notes: string | null;
}

export interface PurchaseRfqVendorDto {
  id: string;
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string | null;
  supplier_pic_name?: string | null;
  supplier_email?: string | null;
  supplier_phone?: string | null;
  quote_status: RfqVendorQuoteStatus;
  quote_reference: string | null;
  quoted_total: number | null;
  lead_time_days: number | null;
  payment_terms_notes: string | null;
  valid_until: string | null;
  quoted_at: string | null;
  notes: string | null;
  line_quotes: PurchaseRfqVendorLineQuoteDto[];
}

export interface PurchaseRfqComparisonRankedVendorDto {
  rank: number;
  rfq_vendor_id: string;
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string | null;
  quote_status: RfqVendorQuoteStatus;
  quote_reference: string | null;
  quoted_total: number;
  delta_from_lowest: number;
  lead_time_days: number | null;
  valid_until: string | null;
}

export interface PurchaseRfqComparisonVendorOfferDto {
  rfq_vendor_id: string;
  supplier_id: string;
  supplier_name: string | null;
  quote_status: RfqVendorQuoteStatus;
  quoted_unit_price: number | null;
  quoted_line_total: number | null;
  variance_vs_target: number | null;
  notes: string | null;
}

export interface PurchaseRfqComparisonLineDto {
  rfq_line_id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  qty_requested: number;
  target_unit_price: number | null;
  lowest_unit_price: number | null;
  lowest_vendor_id: string | null;
  lowest_supplier_id: string | null;
  vendor_offers: PurchaseRfqComparisonVendorOfferDto[];
}

export interface PurchaseRfqComparisonDto {
  quoted_vendor_count: number;
  invited_vendor_count: number;
  lowest_total_vendor_id: string | null;
  lowest_total_supplier_id: string | null;
  lowest_quoted_total: number | null;
  best_lead_time_days: number | null;
  ranked_vendors: PurchaseRfqComparisonRankedVendorDto[];
  lines: PurchaseRfqComparisonLineDto[];
}

export interface PurchaseRfqDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  brand_name?: string | null;
  legal_name?: string | null;
  show_legal_subtitle?: boolean;
  logo_data_url?: string | null;
  purchase_requisition_id: string | null;
  pr_number: string | null;
  rfq_number: string;
  title: string;
  status: PurchaseRfqStatus;
  submission_deadline: string | null;
  awarded_supplier_id: string | null;
  awarded_supplier_code: string | null;
  awarded_supplier_name: string | null;
  awarded_purchase_order_id: string | null;
  awarded_po_number: string | null;
  awarded_by_name: string | null;
  awarded_at: string | null;
  award_reason: string | null;
  notes: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string | null;
  invited_vendor_count: number;
  quoted_vendor_count: number;
  can_edit: boolean;
  can_open: boolean;
  can_record_quote: boolean;
  can_award: boolean;
  can_cancel: boolean;
  lines: PurchaseRfqLineDto[];
  vendors: PurchaseRfqVendorDto[];
  comparison?: PurchaseRfqComparisonDto;
}

export interface PurchaseRfqDetailDto extends PurchaseRfqDto {
  comparison: PurchaseRfqComparisonDto;
}

export interface PurchaseRfqIndexSummaryDto {
  total_count: number;
  draft_count: number;
  active_count: number;
  awarded_count: number;
}

export type LandedCostAllocationMethod =
  | "BY_VALUE"
  | "BY_QTY"
  | "BY_WEIGHT"
  | "EQUAL";

export type LandedCostVoucherStatus = "DRAFT" | "POSTED" | "CANCELLED";

export interface LandedCostComponentDto {
  type: string;
  description?: string | null;
  amount: number;
}

export interface LandedCostLinkedGrnDto {
  id: string;
  grn_number: string;
  received_at: string | null;
}

export interface LandedCostAllocationDto {
  id: string;
  goods_received_note_id: string;
  grn_number?: string | null;
  goods_received_note_line_id: string;
  product_id: string;
  sku?: string | null;
  product_name?: string | null;
  base_uom?: string | null;
  base_qty: number;
  remaining_qty: number;
  sold_qty: number;
  weight_basis: number;
  value_basis: number;
  allocated_cost: number;
  inventory_capitalized_amount: number;
  cogs_adjustment_amount: number;
  variance_amount: number;
  unit_cost_increment: number;
}

export interface LandedCostVoucherDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name?: string | null;
  voucher_number: string;
  voucher_date: string | null;
  status: LandedCostVoucherStatus;
  allocation_method: LandedCostAllocationMethod;
  supplier_bill_id: string | null;
  bill_number?: string | null;
  expense_coa_id: string | null;
  expense_coa_code?: string | null;
  expense_coa_name?: string | null;
  currency_code: string;
  exchange_rate: number;
  foreign_total_cost: number;
  total_cost: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  cost_components: LandedCostComponentDto[];
  notes: string | null;
  journal_entry_id: string | null;
  journal_number?: string | null;
  created_by_name: string | null;
  posted_by_name: string | null;
  posted_at: string | null;
  created_at: string | null;
  grns: LandedCostLinkedGrnDto[];
  allocations?: LandedCostAllocationDto[];
}

export interface StoreLandedCostPayload {
  branch_id?: string;
  voucher_date?: string;
  allocation_method: LandedCostAllocationMethod;
  supplier_bill_id?: string | null;
  expense_coa_id?: string | null;
  currency_code?: string;
  exchange_rate?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  grn_ids: string[];
  cost_components: LandedCostComponentDto[];
  notes?: string | null;
}

export type PurchasingWithholdingCategory = "PPH_23" | "PPH_4_2" | "PPH_22";

export interface PurchasingWithholdingMappingDto {
  id: string;
  code: string;
  name: string;
  tax_category: PurchasingWithholdingCategory | string;
  tax_object_code: string;
  rate_npwp: number;
  rate_non_npwp: number;
  coa_payable_id: string | null;
  is_active: boolean;
}

export interface PurchasingWithholdingPresetDto {
  code: string;
  name: string;
  tax_category: PurchasingWithholdingCategory;
  tax_object_code: string;
  rate_npwp: number;
  rate_non_npwp: number;
}

export interface PurchasingWithholdingCertificateDto {
  id: string;
  branch_id: string;
  branch_code?: string | null;
  branch_name?: string | null;
  period_ym: string;
  direction: "PAYABLE" | "RECEIVABLE" | string;
  tax_category: PurchasingWithholdingCategory | string;
  tax_mapping_id: string | null;
  mapping_code?: string | null;
  mapping_name?: string | null;
  tax_object_code: string;
  certificate_number: string;
  certificate_date: string | null;
  counterparty_type: string;
  counterparty_id: string | null;
  counterparty_name: string;
  counterparty_npwp: string | null;
  source_type: string;
  source_id: string | null;
  dpp_amount: number;
  tax_rate: number;
  tax_amount: number;
  status: "DRAFT" | "ISSUED" | "REPORTED" | "VOID" | string;
  notes: string | null;
  created_at: string | null;
}
