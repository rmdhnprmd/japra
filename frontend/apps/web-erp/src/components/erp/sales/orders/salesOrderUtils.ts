import type { SalesOrderStatus } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

const SALES_ORDER_TONE_OVERRIDES = {
  DRAFT: "neutral",
  PARTIALLY_DELIVERED: "sky",
} as const;

/**
 * Semantic status pill tone used across Sales Orders list and detail workspaces.
 */
export function resolveSalesOrderBadgeTone(status: SalesOrderStatus): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, SALES_ORDER_TONE_OVERRIDES);
}

export function resolveSalesOrderWatermark(status: string): string | null {
  switch (status) {
    case "DRAFT":
      return "DRAFT";
    case "PENDING_APPROVAL":
      return "PENDING APPROVAL";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return null;
  }
}

export function resolveSalesOrderPrintLabel(status: string): string {
  return status === "DRAFT" ? "Preview Draft" : "Print / PDF";
}
