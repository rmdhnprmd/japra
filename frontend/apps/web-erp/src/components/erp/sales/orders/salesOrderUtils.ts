import type { SalesOrderDetailDto, SalesOrderStatus } from "@japra/api-contract";
import type { ErpDocumentAuditEntry } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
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

export function getSalesOrderQtyTotals(order: SalesOrderDetailDto) {
  return order.lines.reduce(
    (acc, line) => ({
      ordered: acc.ordered + line.ordered_qty,
      delivered: acc.delivered + line.delivered_qty,
      remaining: acc.remaining + line.remaining_qty,
    }),
    { ordered: 0, delivered: 0, remaining: 0 },
  );
}

export function buildSalesOrderAuditEntries(order: SalesOrderDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: order.created_by_name ?? "Sales Staff",
      timestamp: order.created_at,
    },
    ...(order.submitted_at
      ? [
          {
            label: "Submitted",
            actor: order.created_by_name ?? "Sales Staff",
            timestamp: order.submitted_at,
          },
        ]
      : []),
    ...(order.approved_by_name
      ? [
          {
            label: "Approved",
            actor: order.approved_by_name,
            timestamp: order.approved_at ?? order.confirmed_at,
          },
        ]
      : order.confirmed_at
        ? [
            {
              label: "Confirmed",
              actor:
                order.payment_terms_type === "CASH" && !order.has_special_discount
                  ? "Auto-Confirmed (Cash Policy)"
                  : "Auto-Confirmed",
              timestamp: order.confirmed_at,
            },
          ]
        : []),
  ];
}
