import type { DocumentSlaDto } from "./common";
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
  units_produced?: number | null;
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
  approval_sla?: DocumentSlaDto | null;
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
  depreciation_method?: string;
  acquisition_cost: number;
  salvage_value: number;
  useful_life_months: number;
  total_units?: number | null;
  units_produced_total?: number;
  units_produced?: number | null;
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
  approval_sla?: DocumentSlaDto | null;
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
    depreciation_methods?: string[];
    fiscal_groups?: Array<{
      code: string;
      label: string;
      years: number;
      sl_rate: number;
      db_rate: number | null;
      allows_db: boolean;
    }>;
  };
}

export interface DualBookScheduleRow {
  fiscal_year: number;
  year_index: number | null;
  commercial_projected_depreciation: number;
  commercial_posted_depreciation: number;
  commercial_depreciation_amount: number;
  opening_fiscal_nbv: number | null;
  fiscal_depreciation_amount: number;
  closing_fiscal_accumulated: number | null;
  closing_fiscal_nbv: number | null;
  fiscal_correction_amount: number;
  correction_type: "POSITIVE" | "NEGATIVE" | "NONE";
}

export interface AssetDualBookResponse {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  commercial_method: string;
  useful_life_months: number;
  fiscal_group: string | null;
  fiscal_group_label: string | null;
  fiscal_depreciation_method: string | null;
  fiscal_useful_life_years: number | null;
  fiscal_rate: number | null;
  summary: {
    total_commercial_projected: number;
    total_commercial_posted: number;
    total_fiscal_depreciation: number;
    total_positive_correction: number;
    total_negative_correction: number;
    net_fiscal_correction: number;
  };
  rows: DualBookScheduleRow[];
}

export interface FiscalReconciliationItem {
  asset_id: string;
  asset_code: string;
  asset_tag: string;
  asset_name: string;
  branch_id: string;
  branch_name: string | null;
  category: string;
  acquisition_date: string | null;
  acquisition_cost: number;
  commercial_method: string;
  fiscal_group: string | null;
  fiscal_depreciation_method: string | null;
  fiscal_rate: number | null;
  opening_fiscal_nbv: number;
  fiscal_depreciation_amount: number;
  closing_fiscal_nbv: number;
  posted_commercial_depreciation: number;
  projected_commercial_depreciation: number;
  commercial_depreciation_amount: number;
  fiscal_correction_amount: number;
  correction_type: "POSITIVE" | "NEGATIVE" | "NONE";
}

export interface AssetFiscalReconciliationResponse {
  fiscal_year: number;
  branch_id: string | null;
  summary: {
    asset_count: number;
    total_commercial_depreciation: number;
    total_posted_commercial_depreciation: number;
    total_fiscal_depreciation: number;
    total_positive_correction: number;
    total_negative_correction: number;
    net_fiscal_correction: number;
  };
  items: FiscalReconciliationItem[];
}

export interface FixedAssetDetailResponse {
  asset: FixedAssetRecord;
  tag_payload: AssetTagPayload;
  dual_book?: AssetDualBookResponse;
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
  units_by_asset?: Record<string, number>;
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
