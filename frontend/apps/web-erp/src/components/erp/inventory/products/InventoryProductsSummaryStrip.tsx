import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";
import type { InventoryProductsSummaryDto } from "@/lib/workspace/client/inventoryCatalogClient";

const HEALTHY_COLOR = "var(--text)";
const RESTOCK_COLOR = "var(--muted)";

interface InventoryProductsSummaryStripProps {
  summary: InventoryProductsSummaryDto;
  className?: string;
}

/**
 * Branch-scoped inventory catalog summary: total Moving Average valuation
 * split between healthy and at-risk SKUs, plus low stock, out of stock, and in-transit cues.
 */
export function InventoryProductsSummaryStrip({
  summary,
  className,
}: InventoryProductsSummaryStripProps) {
  const canChart =
    summary.tracked_skus > 0 &&
    summary.healthy_skus >= 0 &&
    summary.at_risk_skus >= 0;

  const trackedHint = `Across ${summary.tracked_skus} tracked ${summary.tracked_skus === 1 ? "SKU" : "SKUs"} in this branch scope`;
  const primaryHint =
    summary.non_stock_skus > 0
      ? `${trackedHint} · ${summary.non_stock_skus} non-stock`
      : trackedHint;

  const figures: ErpSummaryFigure[] = [
    {
      key: "low-stock",
      label: "Low stock",
      value: summary.low_stock_skus,
      tone: summary.low_stock_skus > 0 ? "warning" : "default",
      hint:
        summary.low_stock_skus === 0
          ? "All SKUs above reorder level"
          : "At or below reorder level",
    },
    {
      key: "out-of-stock",
      label: "Out of stock",
      value: summary.out_of_stock_skus,
      tone: summary.out_of_stock_skus > 0 ? "danger" : "default",
      hint:
        summary.out_of_stock_skus === 0
          ? "No zero-stock SKUs"
          : "Zero on-hand balance",
    },
    {
      key: "in-transit",
      label: "In transit",
      value: summary.in_transit_skus,
      tone: "default",
      hint:
        summary.in_transit_skus === 0
          ? "No stock in transit"
          : `${formatIdr(summary.in_transit_value)} moving`,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Inventory valuation and stock health summary"
      className={className}
      primary={{
        label: "Inventory valuation",
        value: formatIdr(summary.total_stock_value),
        hint: primaryHint,
        children: canChart ? (
          <ErpSummaryBreakdown
            total={summary.tracked_skus}
            items={[
              {
                key: "healthy",
                label: "Healthy",
                value: summary.healthy_skus,
                color: HEALTHY_COLOR,
              },
              {
                key: "needs-restock",
                label: "Needs restock",
                value: summary.at_risk_skus,
                color: RESTOCK_COLOR,
              },
            ]}
          />
        ) : null,
      }}
      figures={figures}
    />
  );
}
