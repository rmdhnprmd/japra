import type { DocumentSlaDto } from "./common";

export type FixedAssetStatus = "ASSET_REGISTERED" | "IN_SERVICE" | "MAINTENANCE_SCHEDULED" | "DEPRECIATED" | "DISPOSED";
export type FixedAssetCategory = "EQUIPMENT" | "MACHINERY" | "VEHICLE" | "IT_HARDWARE" | "FURNITURE" | "FACILITY" | string;
export type AssetDepreciationMethod = "STRAIGHT_LINE" | "DECLINING_BALANCE" | "UNITS_OF_PRODUCTION";
export type FiscalDepreciationGroup =
  | "KEL_1"
  | "KEL_2"
  | "KEL_3"
  | "KEL_4"
  | "BANGUNAN_PERMANEN"
  | "BANGUNAN_NON_PERMANEN";
export type FiscalDepreciationMethod = "FISCAL_STRAIGHT_LINE" | "FISCAL_DECLINING_BALANCE";
export type AssetMaintenanceType = "PREVENTIVE" | "CORRECTIVE" | "EMERGENCY";
export type AssetScheduleMaintenanceType = "PREVENTIVE" | "INSPECTION" | "CALIBRATION";
export type AssetScheduleStatus = "ACTIVE" | "PAUSED" | "COMPLETED";
export type AssetTicketStatus = "OPEN" | "SCHEDULED" | "PENDING_APPROVAL" | "APPROVED" | "COMPLETED" | "CANCELLED";

export interface FixedAssetRecord {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  asset_code: string;
  asset_tag: string;
  name: string;
  category: FixedAssetCategory;
  location_label: string | null;
  serial_number: string | null;
  acquisition_date: string | null;
  in_service_date: string | null;
  acquisition_cost: number;
  salvage_value: number;
  useful_life_months: number;
  depreciation_method: AssetDepreciationMethod | string;
  total_units?: number | null;
  units_produced_total?: number;
  fiscal_group?: FiscalDepreciationGroup | string | null;
  fiscal_depreciation_method?: FiscalDepreciationMethod | string | null;
  fiscal_useful_life_years?: number | null;
  fiscal_rate?: number | null;
  fiscal_accumulated_depreciation?: number;
  fiscal_net_book_value?: number | null;
  monthly_depreciation_estimate: number;
  accumulated_depreciation: number;
  net_book_value: number;
  last_depreciated_period: string | null;
  status: FixedAssetStatus;
  supplier_id: string | null;
  supplier_name: string | null;
  supplier_bill_id: string | null;
  supplier_bill_line_id?: string | null;
  purchase_order_id?: string | null;
  acquisition_journal_entry_id: string | null;
  notes: string | null;
  created_by: string | null;
  creator_name: string | null;
  verified_by: string | null;
  verifier_name: string | null;
  verified_at: string | null;
  disposed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AssetTagPayload {
  asset_id: string;
  asset_code: string;
  asset_tag: string;
  name: string;
  category: string;
  location_label: string | null;
  serial_number: string | null;
  branch_code: string | null;
  branch_name: string | null;
  acquisition_date: string | null;
  status: FixedAssetStatus;
  barcode_value: string;
  qr_payload: string;
}

export interface AssetMaintenanceScheduleRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  asset_tag: string | null;
  schedule_code: string;
  title: string;
  maintenance_type: AssetScheduleMaintenanceType;
  interval_days: number;
  next_due_date: string | null;
  last_performed_date: string | null;
  estimated_cost: number;
  vendor_name: string | null;
  status: AssetScheduleStatus;
  is_overdue: boolean;
  notes: string | null;
  created_by: string | null;
  creator_name: string | null;
  created_at: string | null;
}

export interface AssetMaintenanceTicketRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  asset_tag: string | null;
  schedule_id: string | null;
  ticket_number: string;
  title: string;
  issue_description: string | null;
  maintenance_type: AssetMaintenanceType;
  scheduled_date: string | null;
  completed_date: string | null;
  vendor_name: string | null;
  estimated_cost: number;
  actual_cost: number;
  settlement_coa_code: string | null;
  status: AssetTicketStatus;
  approval_item_id: string | null;
  approval_status: string | null;
  approval_tier_level: number | null;
  approval_rule_code: string | null;
  approval_sla?: DocumentSlaDto | null;
  journal_entry_id: string | null;
  journal_number: string | null;
  created_by: string | null;
  creator_name: string | null;
  approved_by: string | null;
  approver_name: string | null;
  approved_at: string | null;
  completed_by: string | null;
  completer_name: string | null;
  completed_at: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface AssetWorkspaceSummary {
  total_assets: number;
  active_assets: number;
  maintenance_assets: number;
  disposed_assets: number;
  total_acquisition_cost: number;
  total_accumulated_depreciation: number;
  total_net_book_value: number;
  open_maintenance_tickets: number;
  pending_disposals: number;
  branch_has_accountant: boolean;
}

export interface CreateFixedAssetPayload {
  branch_id?: string;
  asset_code?: string;
  asset_tag?: string;
  name: string;
  category?: string;
  location_label?: string | null;
  serial_number?: string | null;
  acquisition_date: string;
  in_service_date?: string | null;
  acquisition_cost: number;
  salvage_value?: number;
  useful_life_months: number;
  depreciation_method?: AssetDepreciationMethod;
  total_units?: number | null;
  fiscal_group?: FiscalDepreciationGroup | null;
  fiscal_depreciation_method?: FiscalDepreciationMethod | null;
  activate_immediately?: boolean;
  supplier_id?: string | null;
  supplier_bill_id?: string | null;
  funding_coa_code?: "1101" | "1102" | "2101" | "3999";
  skip_acquisition_journal?: boolean;
  notes?: string | null;
}

export interface CreateAssetSchedulePayload {
  asset_id: string;
  schedule_code?: string;
  title: string;
  maintenance_type?: AssetScheduleMaintenanceType;
  interval_days: number;
  next_due_date: string;
  estimated_cost?: number;
  vendor_name?: string | null;
  notes?: string | null;
}

export interface CreateAssetTicketPayload {
  asset_id: string;
  schedule_id?: string | null;
  title: string;
  issue_description?: string | null;
  maintenance_type?: AssetMaintenanceType;
  scheduled_date?: string;
  vendor_name?: string | null;
  estimated_cost?: number;
  settlement_coa_code?: "1101" | "1102" | "2101";
  initial_status?: "OPEN" | "SCHEDULED";
  notes?: string | null;
}
