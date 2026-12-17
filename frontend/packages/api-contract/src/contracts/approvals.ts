import type { DocumentSlaDto, DocumentTraceDto, PaginationMetaDto } from "./common";

export interface ApprovalTimelineEntryDto {
  action: string;
  actor_id?: string | null;
  actor_name: string;
  role: string;
  tier_level?: number;
  rule_code?: string | null;
  notes?: string | null;
  settlement?: Record<string, unknown> | null;
  at: string;
}

export type ApprovalTabKey = "needs_my_decision" | "payroll_final" | "pending" | "escalated" | "history" | "my_submissions";

export type ApprovalSortKey = "document" | "party" | "submitter" | "amount" | "status" | "sla" | "date";
export type ApprovalSortDir = "asc" | "desc";
export type ApprovalDateRangePreset = "ALL" | "7D" | "30D" | "THIS_MONTH";

export interface ApprovalBankSnapshotDto {
  bank_code: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
}

export interface ApprovalPoLineDetailDto {
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  ordered_qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface ApprovalBillLineDetailDto {
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export type ApprovalSubjectDetailsDto =
  | {
      kind: "SUPPLIER_BANK_CHANGE";
      supplier_code: string | null;
      supplier_name: string | null;
      supplier_pic_name?: string | null;
      supplier_avatar_data_url?: string | null;
      previous_bank: ApprovalBankSnapshotDto | null;
      proposed_bank: ApprovalBankSnapshotDto | null;
      proposed_bank_missing?: boolean;
    }
  | {
      kind: "PO";
      po_number: string;
      supplier_code: string | null;
      supplier_name: string | null;
      supplier_pic_name?: string | null;
      supplier_avatar_data_url?: string | null;
      expected_delivery_date: string | null;
      notes: string | null;
      lines: ApprovalPoLineDetailDto[];
    }
  | {
      kind: "SUPPLIER_BILL";
      bill_number: string;
      supplier_code?: string | null;
      supplier_name: string | null;
      supplier_pic_name?: string | null;
      supplier_avatar_data_url?: string | null;
      po_number: string | null;
      vendor_invoice_no: string | null;
      tax_invoice_no: string | null;
      due_date: string | null;
      notes: string | null;
      sod_path: string | null;
      three_way_match: {
        matched: boolean;
        is_po_linked: boolean;
        po_subtotal: number;
        grn_received_subtotal: number;
        bill_subtotal: number;
        bill_tax: number;
        mismatch_reason: string | null;
      } | null;
      lines: ApprovalBillLineDetailDto[];
    }
  | {
      kind: "AP_SETTLEMENT";
      bill_number: string;
      supplier_code?: string | null;
      supplier_name: string | null;
      supplier_pic_name?: string | null;
      supplier_avatar_data_url?: string | null;
      po_number: string | null;
      vendor_invoice_no: string | null;
      due_date: string | null;
      bill_status: string;
      bill_total_amount: number;
      already_paid_amount: number;
      requested_settlement_amount: number;
      remaining_after_settlement: number;
      notes: string | null;
      lines: ApprovalBillLineDetailDto[];
    }
  | {
      kind: "SALES_ORDER";
      so_number: string;
      status: string;
      customer_code: string | null;
      customer_name: string | null;
      customer_pic_name?: string | null;
      customer_avatar_data_url?: string | null;
      payment_terms_type: string;
      discount_amount: number;
      has_special_discount: boolean;
      total_amount: number;
      notes: string | null;
      lines: Array<ApprovalPoLineDetailDto & { discount_amount: number }>;
    }
  | {
      kind: "AR_VERIFICATION";
      invoice_id: string;
      invoice_number: string;
      invoice_status: string;
      so_number: string | null;
      due_date: string | null;
      notes: string | null;
      customer_code?: string | null;
      customer_name: string | null;
      customer_pic_name?: string | null;
      customer_avatar_data_url?: string | null;
      invoice_total_amount: number;
      paid_amount: number;
      credited_amount: number;
      current_open_balance: number;
      requested_amount: number;
      will_allocate_to_ar: number;
      overpayment_amount: number;
      requires_overpayment_confirmation: boolean;
      payment_date: string | null;
      transfer_reference: string | null;
      cash_bank_account_id: string | null;
      cash_bank_account_name: string | null;
      active_unposted_credit_notes_total: number;
      credit_notes: Array<{ id: string; cn_number: string; status: string; total_amount: number }>;
      lines: ApprovalBillLineDetailDto[];
    }
  | {
      kind: "CUSTOMER_REFUND";
      refund_id: string;
      refund_number: string;
      refund_status: string;
      customer_id: string;
      customer_code?: string | null;
      customer_name: string | null;
      customer_pic_name?: string | null;
      customer_avatar_data_url?: string | null;
      branch_id: string;
      branch_name: string | null;
      cash_bank_account_id: string;
      cash_bank_account_name: string | null;
      cash_bank_balance: number | null;
      amount: number;
      refund_date: string | null;
      transfer_reference: string | null;
      reason: string;
      notes: string | null;
      live_gross_credit: number;
      live_reserved_credit: number;
      live_available_credit: number;
    }
  | {
      kind: "MANUAL_JOURNAL";
      journal_reference: string;
      posting_date: string | null;
      description: string | null;
      total_debit: number;
      total_credit: number;
      lines: Array<{ coa_code: string; coa_name: string | null; debit: number; credit: number; memo: string | null }>;
    }
  | {
      kind: "GENERIC";
      subject_type: string;
      subject_reference: string | null;
      subject_summary: string | null;
      amount: number;
      customer_code?: string | null;
      customer_name?: string | null;
      customer_pic_name?: string | null;
      customer_avatar_data_url?: string | null;
      payload_highlights: Array<{ label: string; value: string }>;
    };

export interface ApprovalItemDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code: string | null;
  branch_timezone: string;
  subject_type: string;
  subject_id: string;
  subject_reference: string | null;
  subject_summary: string | null;
  maker_user_id: string;
  maker_name: string;
  maker_avatar_data_url?: string | null;
  amount: number;
  tier_level: 1 | 2;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REQUEST_CHANGES" | "ESCALATED" | "CANCELLED";
  rule_code: string | null;
  resubmit_count: number;
  version: number;
  first_submitted_at: string | null;
  cumulative_age_hours: number;
  sla_due_at: string | null;
  sla_warning_at?: string | null;
  sla_breach_at?: string | null;
  sla_warning_sent_at?: string | null;
  sla_breached_at?: string | null;
  sla_paused_at: string | null;
  is_overdue: boolean;
  sla?: DocumentSlaDto | null;
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  has_anomaly_flag: boolean;
  requires_single_owner_override: boolean;
  is_payroll_final: boolean;
  payroll_sub_batch: "REGULAR" | "EXECUTIVE" | "OWNER" | null;
  is_period_reopen: boolean;
  auditor_oversight?: { requires_auditor_oversight: boolean; auditor_challenge_expires_at: string | null; dev_auditor_token?: string | null } | null;
  bulk_eligible: boolean;
  bulk_ineligible_reason: string | null;
  is_maker: boolean;
  can_approve: boolean;
  can_resubmit: boolean;
  subject_details?: ApprovalSubjectDetailsDto | null;
  timeline: ApprovalTimelineEntryDto[];
}

export interface ApprovalsIndexResponseDto {
  tab: ApprovalTabKey;
  counts: {
    needs_my_decision: number;
    payroll_final: number;
    pending: number;
    escalated: number;
    my_submissions: number;
  };
  filter_counts?: Record<string, number>;
  pagination?: PaginationMetaDto;
  subscription_read_only: boolean;
  can_access_payroll_final: boolean;
  is_deputy: boolean;
  items: ApprovalItemDto[];
}

export interface ApprovalShowResponseDto {
  item: ApprovalItemDto;
  subscription_read_only: boolean;
  is_deputy: boolean;
  trace?: DocumentTraceDto | null;
}

export interface BulkApproveResultDto {
  approved_count: number;
  skipped_count: number;
  summary: string;
  approved_ids: string[];
  skipped: Array<{
    id: string;
    subject_reference?: string | null;
    reason: string;
    rule_code: string | null;
  }>;
}
