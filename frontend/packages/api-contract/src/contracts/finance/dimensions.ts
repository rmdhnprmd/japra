export type CostCenterType = "COST_CENTER" | "PROFIT_CENTER";

export interface CostCenterDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  parent_id: string | null;
  parent_name: string | null;
  code: string;
  name: string;
  center_type: CostCenterType;
  description: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface DepartmentDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  parent_id: string | null;
  parent_name: string | null;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface AnalyticDimensionFilterDto {
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
}
