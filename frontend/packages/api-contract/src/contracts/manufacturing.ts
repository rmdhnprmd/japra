export type ManufacturingBomStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export type ManufacturingWorkOrderStatus =
  | "DRAFT"
  | "RELEASED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export interface ManufacturingBomItemRecord {
  id: string;
  component_product_id: string;
  component_sku: string;
  component_name: string;
  qty_required: number;
  scrap_pct: number;
  notes: string | null;
}

export interface ManufacturingBomRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  bom_code: string;
  name: string;
  finished_product_id: string;
  finished_product_sku: string;
  finished_product_name: string;
  output_qty: number;
  version: number;
  status: ManufacturingBomStatus;
  standard_overhead_cost: number;
  standard_labor_cost: number;
  notes: string | null;
  items: ManufacturingBomItemRecord[];
  created_at: string;
  updated_at: string;
}

export interface ManufacturingWorkOrderRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  wo_number: string;
  bom_id: string;
  bom_code: string;
  bom_name: string;
  finished_product_id: string;
  finished_product_sku: string;
  finished_product_name: string;
  planned_qty: number;
  completed_qty: number;
  scrap_qty: number;
  status: ManufacturingWorkOrderStatus;
  scheduled_date: string;
  started_at: string | null;
  completed_at: string | null;
  total_material_cost: number;
  total_overhead_cost: number;
  total_labor_cost: number;
  total_scrap_cost: number;
  total_fg_cost: number;
  notes: string | null;
  created_at: string;
}

export interface ManufacturingWorkOrderDetailRecord extends ManufacturingWorkOrderRecord {
  required_materials: Array<{
    component_product_id: string;
    component_sku: string;
    component_name: string;
    expected_qty: number;
    consumed_qty: number;
    remaining_qty: number;
  }>;
  consumptions: Array<{
    id: string;
    component_product_id: string;
    component_sku: string;
    component_name: string;
    qty_consumed: number;
    unit_cost: number;
    total_cost: number;
    stock_movement_id: string | null;
    journal_entry_id: string | null;
    consumed_at: string;
  }>;
  outputs: Array<{
    id: string;
    good_qty: number;
    scrap_qty: number;
    unit_cost: number;
    fg_total_cost: number;
    scrap_cost: number;
    overhead_cost: number;
    labor_cost: number;
    stock_movement_id: string | null;
    journal_entry_id: string | null;
    received_at: string;
  }>;
}

export interface ManufacturingWorkOrdersOverviewResponse {
  summary: {
    active_boms: number;
    draft_orders: number;
    released_orders: number;
    in_progress_orders: number;
    completed_orders: number;
  };
  work_orders: ManufacturingWorkOrderRecord[];
}
