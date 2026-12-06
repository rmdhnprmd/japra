import type {
  AssetMaintenanceScheduleRecord,
  AssetMaintenanceTicketRecord,
  AssetTagPayload,
  AssetWorkspaceSummary,
  FixedAssetRecord,
} from "./assets";

export type AssetDepreciationRunStatus = "DRAFT" | "PENDING_APPROVAL" | "VERIFIED_POSTED";
export type AssetDisposalReason = "SCRAPPED" | "SOLD" | "LOST";
export type AssetDisposalStatus =
  | "DRAFT"
  | "BOOK_VALUE_VERIFIED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";
export type AssetApprovalDecision = "APPROVE" | "REQUEST_REVISION" | "REQUEST_CHANGES" | "REJECT";

export interface AssetDepreciationLineRecord {
  id: string;
  run_id: string;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  asset_tag: string | null;
  period_year_month: string;
  opening_accumulated_depreciation: number;
  depreciation_amount: number;
  closing_accumulated_depreciation: number;
  closing_net_book_value: number;
}

export interface AssetDepreciationRunRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  run_number: string;
  period_year_month: string;
  posting_date: string | null;
  asset_count: number;
  total_depreciation_amount: number;
  status: AssetDepreciationRunStatus;
  journal_entry_id: string | null;
  journal_number: string | null;
  approval_item_id: string | null;
  approval_status: string | null;
  approval_tier_level: number | null;
  approval_rule_code: string | null;
  created_by: string | null;
  creator_name: string | null;
  verified_by: string | null;
  verifier_name: string | null;
  verified_at: string | null;
  notes: string | null;
  lines: AssetDepreciationLineRecord[];
  created_at: string | null;
}

export interface AssetDepreciationPreviewLine {
  asset_id: string;
  branch_id: string;
  branch_name: string | null;
  asset_code: string;
  asset_tag: string;
  asset_name: string;
  acquisition_cost: number;
  salvage_value: number;
  useful_life_months: number;
  opening_accumulated_depreciation: number;
  depreciation_amount: number;
  closing_accumulated_depreciation: number;
  closing_net_book_value: number;
}

export interface AssetDepreciationPreviewResponse {
  period_year_month: string;
  posting_date: string;
  existing_run_status: AssetDepreciationRunStatus | null;
  existing_run_id: string | null;
  asset_count: number;
  total_depreciation_amount: number;
  branch_has_accountant: boolean;
  lines: AssetDepreciationPreviewLine[];
}

export interface AssetDisposalRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  asset_tag: string | null;
  disposal_number: string;
  disposal_reason: AssetDisposalReason;
  disposal_date: string | null;
  disposal_proceeds: number;
  settlement_coa_code: string | null;
  acquisition_cost_snapshot: number;
  accumulated_depreciation_snapshot: number;
  book_value_at_disposal: number;
  gain_loss_amount: number;
  status: AssetDisposalStatus;
  notes: string | null;
  verification_notes: string | null;
  decision_notes: string | null;
  requested_by: string | null;
  requester_name: string | null;
  verified_by: string | null;
  verifier_name: string | null;
  verified_at: string | null;
  approval_item_id: string | null;
  approval_status: string | null;
  approval_tier_level: number | null;
  approval_rule_code: string | null;
  approved_by: string | null;
  approver_name: string | null;
  approved_at: string | null;
  journal_entry_id: string | null;
  journal_number: string | null;
  created_at: string | null;
}

export interface AssetsOverviewResponse {
  summary: AssetWorkspaceSummary;
  assets: FixedAssetRecord[];
  maintenance_schedules: AssetMaintenanceScheduleRecord[];
  maintenance_tickets: AssetMaintenanceTicketRecord[];
  depreciation_runs: AssetDepreciationRunRecord[];
  disposals: AssetDisposalRecord[];
  lookups: {
    suppliers: Array<{ id: string; code: string; name: string }>;
    categories: string[];
  };
}

export interface FixedAssetDetailResponse {
  asset: FixedAssetRecord;
  tag_payload: AssetTagPayload;
  schedules: AssetMaintenanceScheduleRecord[];
  tickets: AssetMaintenanceTicketRecord[];
  depreciation_lines: AssetDepreciationLineRecord[];
  disposals: AssetDisposalRecord[];
}

export interface CreateDepreciationRunPayload {
  branch_id?: string;
  period_year_month: string;
  posting_date?: string;
  verify_immediately?: boolean;
  notes?: string | null;
}

export interface RequestAssetDisposalPayload {
  disposal_reason: AssetDisposalReason;
  disposal_date?: string;
  disposal_proceeds?: number;
  settlement_coa_code?: "1101" | "1102" | "1120";
  notes?: string | null;
}

export interface AssetApprovalDecisionPayload {
  decision: AssetApprovalDecision;
  decision_notes?: string;
  online_pin?: string;
  override_reason?: string;
}
