export {
  resolveBranchStock,
  resolveProductUomOptions,
  STANDARD_TAX_OPTIONS,
} from "@/components/erp/shared/line-items/lineItemUtils";

export type {
  DraftSalesLineAmounts,
  DraftSalesLineState,
  DraftSalesTotals,
} from "./salesLineCalculations";
export {
  calculateDraftSalesTotals,
  computeDraftSalesLineAmounts,
  createEmptyDraftSalesLine,
  findLineDiscountExceedingSubtotal,
  isLineDiscountExceedingSubtotal,
} from "./salesLineCalculations";

export type { HydratableSalesLine } from "./salesLineSerialization";
export {
  areDraftSalesLinesEqual,
  hydrateDraftSalesLines,
  serializeDraftQuotationLines,
  serializeDraftSalesOrderLines,
} from "./salesLineSerialization";
