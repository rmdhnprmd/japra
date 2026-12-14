import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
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

function sharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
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
          <div className="max-w-md space-y-2.5">
            <ErpProgressBar
              height="xs"
              trackTone="line"
              max={summary.tracked_skus}
              segments={[
                { value: summary.healthy_skus, color: HEALTHY_COLOR },
                { value: summary.at_risk_skus, color: RESTOCK_COLOR },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={HEALTHY_COLOR} />
                Healthy{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.healthy_skus, summary.tracked_skus)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ErpLegendDot color={RESTOCK_COLOR} />
                Needs restock{" "}
                <span className="tabular-nums text-ink">
                  {sharePercent(summary.at_risk_skus, summary.tracked_skus)}
                </span>
              </span>
            </div>
          </div>
        ) : null,
      }}
      figures={figures}
    />
  );
}
