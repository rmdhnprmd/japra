import type { BusinessUnitType } from "./common";

export interface QuotaSummaryDto {
  tier: string;
  active_business_units: number;
  max_business_units: number | null;
  remaining_business_units: number | null;
  active_branches: number;
  max_branches: number | null;
  remaining_branches: number | null;
  max_pos_devices_per_branch: number | null;
  allowed_unit_types: BusinessUnitType[];
  allowed_addons: string[];
  can_create_custom_roles: boolean;
  can_inter_unit_requisition: boolean;
  can_export_audit: boolean;
}

export interface BranchSummaryDto {
  id: string;
  business_unit_id: string;
  code: string;
  name: string;
  address?: string | null;
  phone_number?: string | null;
  timezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura" | string;
  tax_scheme: "NONE" | "PPN" | "PB1" | string;
  service_charge_rate?: string;
  is_tax_inclusive?: boolean;
  use_bins?: boolean;
  active_modules: string[];
  active_roles: string[];
  offline_sales_limit_hours?: number;
  status: "ACTIVE" | "ARCHIVED";
  member_count?: number;
}

export interface BusinessUnitSummaryDto {
  id: string;
  name: string;
  brand_name?: string | null;
  logo_data_url?: string | null;
  logo_updated_at?: string | null;
  unit_type: BusinessUnitType;
  status: "ACTIVE" | "ARCHIVED";
  created_at?: string | null;
  branches: BranchSummaryDto[];
}

export interface UnitsIndexResponseDto {
  quotas: QuotaSummaryDto;
  business_units: BusinessUnitSummaryDto[];
}
