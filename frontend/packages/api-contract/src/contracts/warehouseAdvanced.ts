export type BatchStatus = "ACTIVE" | "QUARANTINE" | "EXPIRED" | "DEPLETED";
export type BatchSourceType = "GRN" | "MFG_FG" | "TRANSFER_IN" | "MANUAL";
export type BatchAllocationStrategy = "FEFO" | "FIFO";
export type ExpiryAlertSeverity = "EXPIRED" | "CRITICAL_30D" | "WARNING";

export interface WarehouseOverviewDto {
  active_bins: number;
  active_batches: number;
  total_units_tracked: string;
  expired_batches: number;
  expiring_soon_30d: number;
  quarantined_batches: number;
}

export interface WarehouseBinRecord {
  id: string;
  branch_id: string;
  branch_name?: string;
  bin_code: string;
  name: string;
  zone: string | null;
  aisle: string | null;
  rack: string | null;
  level: string | null;
  capacity_qty: string | null;
  is_active: boolean;
  active_batch_count?: number;
  total_qty_on_hand?: string;
  created_at: string;
}

export interface InventoryBatchRecord {
  id: string;
  branch_id: string;
  branch_name: string;
  product_id: string;
  product_sku: string;
  product_name: string;
  bin_id: string | null;
  bin_code: string | null;
  bin_name: string | null;
  batch_number: string;
  manufactured_date: string | null;
  expiry_date: string | null;
  received_at: string;
  qty_initial: string;
  qty_on_hand: string;
  qty_reserved: string;
  unit_cost: string;
  status: BatchStatus;
  source_type: BatchSourceType;
  notes: string | null;
}

export interface ExpiryAlertRecord {
  id: string;
  branch_id: string;
  branch_name: string;
  product_id: string;
  product_sku: string;
  product_name: string;
  bin_id: string | null;
  bin_code: string | null;
  batch_number: string;
  expiry_date: string;
  qty_on_hand: string;
  status: BatchStatus;
  days_remaining: number;
  severity: ExpiryAlertSeverity;
}

export interface BatchAllocationLine {
  batch_id: string;
  batch_number: string;
  bin_id: string | null;
  bin_code: string | null;
  expiry_date: string | null;
  received_at: string;
  allocated_qty: string;
  remaining_on_hand: string;
  unit_cost: string;
}

export interface BatchAllocationResponse {
  strategy: BatchAllocationStrategy;
  dry_run: boolean;
  requested_qty: string;
  allocations: BatchAllocationLine[];
}

export interface BatchMovementRecord {
  id: string;
  branch_id: string;
  batch_id: string;
  batch_number: string;
  product_sku: string;
  product_name: string;
  movement_type: string;
  allocation_strategy: string | null;
  from_bin_code: string | null;
  to_bin_code: string | null;
  qty_delta: string;
  balance_after: string;
  reference_type: string | null;
  notes: string | null;
  created_at: string;
}
