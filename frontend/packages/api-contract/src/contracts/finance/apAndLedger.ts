import type { ApprovalTimelineEntryDto } from "../approvals";
import type { DocumentTraceDto } from "../common";

export type CoaAccountType =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "COGS"
  | "EXPENSE";

export interface ApBillLineDto {
  id: string;
  purchase_order_line_id?: string | null;
  product_id?: string | null;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface ApThreeWayMatchDto {
  matched: boolean;
  is_po_linked: boolean;
  po_subtotal: number;
  grn_received_subtotal: number;
  bill_subtotal: number;
  bill_tax: number;
  mismatch_reason: string | null;
}

export interface ApBillDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  supplier_id: string;
  supplier_name: string | null;
  supplier_bank_code?: string | null;
  supplier_bank_account_number?: string | null;
  supplier_bank_account_holder?: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  bill_number: string;
  vendor_invoice_no: string | null;
  tax_invoice_no: string | null;
  is_vat_creditable?: boolean;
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
  remaining_balance: number;
  due_date: string | null;
  created_by: string | null;
  created_by_name: string | null;
  verified_by_name: string | null;
  approved_by_name: string | null;
  paid_by_name: string | null;
  last_payment_reference: string | null;
  sod_path: string;
  three_way_match: ApThreeWayMatchDto;
  lines: ApBillLineDto[];
}

export interface ApBillDetailDto extends ApBillDto {
  notes: string | null;
  attachment_key: string | null;
  submitted_at: string | null;
  created_at: string | null;
  verified_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface CoaAccountDto {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  account_type: CoaAccountType;
  is_interbranch_clearing: boolean;
  is_system_account: boolean;
  is_active: boolean;
  is_used: boolean;
}

export interface OpeningBalanceSubmissionDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  subject_reference: string | null;
  subject_summary: string | null;
  amount: number;
  status: string;
  maker_name: string | null;
  action_payload: Record<string, unknown> | null;
  created_at: string | null;
}

export interface JournalEntryLineDto {
  id: string;
  coa_id: string;
  coa_code: string | null;
  coa_name: string | null;
  account_type?: CoaAccountType | null;
  cost_center_id?: string | null;
  cost_center_code?: string | null;
  cost_center_name?: string | null;
  department_id?: string | null;
  department_code?: string | null;
  department_name?: string | null;
  project_id?: string | null;
  project_code?: string | null;
  project_name?: string | null;
  debit: number;
  credit: number;
  memo: string | null;
}

export interface JournalEntryRefDto {
  id: string;
  journal_number: string;
  posting_date: string | null;
  created_at: string | null;
}

export interface JournalEntryDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  journal_number: string;
  source_type: string;
  source_id: string | null;
  reversal_of_journal_id: string | null;
  is_reversed: boolean;
  posting_date: string | null;
  transaction_date: string | null;
  status: string;
  description: string | null;
  created_by_name: string | null;
  lines: JournalEntryLineDto[];
}

export interface JournalEntryDetailDto extends JournalEntryDto {
  currency_code?: string | null;
  exchange_rate?: number | null;
  total_debit: number;
  total_credit: number;
  reversal_entry: JournalEntryRefDto | null;
  parent_entry: JournalEntryRefDto | null;
  trace: DocumentTraceDto;
  audit_timeline?: ApprovalTimelineEntryDto[];
}

export interface PendingManualJournalApprovalDto {
  id: string;
  branch_name: string | null;
  subject_reference: string | null;
  subject_summary: string | null;
  amount: number;
  status: string;
  tier_level: number;
  maker_name: string | null;
}
