import type { ProductDto } from "@japra/api-contract";

export type ProductStatusFilter =
  | "ALL"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "IN_TRANSIT"
  | "NON_STOCK"
  | "ARCHIVED";

export const PRODUCT_FILTER_TABS: Array<{ key: ProductStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "LOW_STOCK", label: "Low Stock" },
  { key: "OUT_OF_STOCK", label: "Out of Stock" },
  { key: "IN_TRANSIT", label: "In Transit" },
  { key: "NON_STOCK", label: "Non-Stock" },
  { key: "ARCHIVED", label: "Archived" },
];

export interface ProductStockSummary {
  branchCount: number;
  hasBranchStock: boolean;
  onHandQty: number;
  availableQty: number;
  inTransitQty: number;
  avgUnitCost: number;
  displaySellPrice: number;
  rackLocations: string[];
  isLowStock: boolean;
  isOutOfStock: boolean;
  hasInTransit: boolean;
}

/** Summarize branch stock metrics across one or more branch rows for catalog display and filtering. */
export function summarizeProductStock(product: ProductDto): ProductStockSummary {
  const stocks = product.stocks;
  const branchCount = stocks.length;
  const hasBranchStock = branchCount > 0;

  let onHandQty = 0;
  let availableQty = 0;
  let inTransitQty = 0;
  let weightedCostSum = 0;
  let positiveOnHandSum = 0;
  let isLowStock = false;
  const rackSet = new Set<string>();

  for (const stock of stocks) {
    onHandQty += stock.on_hand_qty;
    availableQty += stock.available_qty;
    inTransitQty += stock.in_transit_qty;
    if (stock.on_hand_qty > 0) {
      positiveOnHandSum += stock.on_hand_qty;
      weightedCostSum += stock.on_hand_qty * stock.avg_unit_cost;
    }
    if (stock.is_low_stock) {
      isLowStock = true;
    }
    if (stock.rack_location) {
      rackSet.add(stock.rack_location);
    }
  }

  let avgUnitCost = 0;
  if (branchCount === 1) {
    avgUnitCost = stocks[0].avg_unit_cost;
  } else if (positiveOnHandSum > 0) {
    avgUnitCost = weightedCostSum / positiveOnHandSum;
  } else if (branchCount > 1) {
    avgUnitCost = Math.max(...stocks.map((s) => s.avg_unit_cost));
  }

  const displaySellPrice =
    branchCount === 1
      ? (stocks[0].branch_sell_price_override ?? product.default_sell_price)
      : product.default_sell_price;

  return {
    branchCount,
    hasBranchStock,
    onHandQty,
    availableQty,
    inTransitQty,
    avgUnitCost,
    displaySellPrice,
    rackLocations: Array.from(rackSet),
    isLowStock: product.is_stock_tracked && isLowStock,
    isOutOfStock: product.is_stock_tracked && (!hasBranchStock || onHandQty <= 0),
    hasInTransit: inTransitQty > 0,
  };
}

/** Check whether a product matches the active Products tab filter. */
export function matchesProductStatusFilter(
  product: ProductDto,
  summary: ProductStockSummary,
  filter: ProductStatusFilter,
): boolean {
  const isArchived = Boolean(product.deleted_at);
  if (filter === "ARCHIVED") {
    return isArchived;
  }
  if (isArchived) {
    return false;
  }

  switch (filter) {
    case "ALL":
      return true;
    case "LOW_STOCK":
      return summary.isLowStock;
    case "OUT_OF_STOCK":
      return summary.isOutOfStock;
    case "IN_TRANSIT":
      return summary.hasInTransit;
    case "NON_STOCK":
      return !product.is_stock_tracked;
  }
}
