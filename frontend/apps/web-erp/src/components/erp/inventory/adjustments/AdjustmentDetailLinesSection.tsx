"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import { InventoryDetailProductCell } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import {
  formatSignedQtyDelta,
  type AdjustmentDetailSummary,
} from "./adjustmentUtils";

function resolveDeltaColorClass(value: number, isCancelled = false): string {
  if (isCancelled) return "text-muted line-through";
  if (value > 0.0001) return "text-[var(--tint-ink-mint)]";
  if (value < -0.0001) return "text-danger-ink";
  return "text-muted";
}

function formatSignedIdr(amount: number): string {
  if (amount > 0.0001) return `+${formatIdr(amount)}`;
  return formatIdr(amount);
}

/**
 * Full-width adjusted SKU line-item breakdown and valuation table for the Stock Adjustment detail view.
 */
export function AdjustmentDetailLinesSection({
  adjustment,
  summary,
}: {
  adjustment: StockAdjustmentDto;
  summary: AdjustmentDetailSummary;
}) {
  const isCancelled = adjustment.status === "CANCELLED";
  const skuWord = summary.lineCount === 1 ? "SKU" : "SKUs";

  return (
    <ErpSplitFormSection
      title="Adjusted Line Items"
      description={
        adjustment.lines.length === 0
          ? "No adjusted line items recorded on this document."
          : `${formatGroupedNumber(summary.lineCount)} ${skuWord} valued at moving-average unit cost snapshots.`
      }
      actions={
        adjustment.lines.length > 0 ? (
          <span className="font-mono text-xs tabular-nums text-muted">
            {formatGroupedNumber(summary.lineCount)} {skuWord} ·{" "}
            {formatSignedQtyDelta(summary.netQtyDelta)} {summary.uomLabel}
          </span>
        ) : undefined
      }
    >
      {adjustment.lines.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message="No line items were recorded for this stock adjustment."
        />
      ) : (
        <ErpTableShell
          minWidthClassName="min-w-[600px] border-collapse"
          head={
            <tr>
              <th className="px-4 py-2.5">Product</th>
              <th className="px-4 py-2.5 text-right">Qty Delta</th>
              <th className="px-4 py-2.5 text-right">Unit Cost</th>
              <th className="px-4 py-2.5 text-right">Value Impact</th>
            </tr>
          }
          foot={
            <tr>
              <td
                colSpan={3}
                className="px-4 py-3 text-right text-xs font-medium text-muted"
              >
                Total Value Impact
              </td>
              <td
                className={cn(
                  "whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums",
                  resolveDeltaColorClass(
                    adjustment.total_value_impact,
                    isCancelled,
                  ),
                )}
              >
                {formatSignedIdr(adjustment.total_value_impact)}
              </td>
            </tr>
          }
        >
          {adjustment.lines.map((line) => {
            const uomSuffix = line.base_uom ? ` ${line.base_uom}` : "";
            return (
              <tr
                key={line.id}
                className="transition-colors hover:bg-surface-2/30"
              >
                <td className="px-4 py-3">
                  <InventoryDetailProductCell
                    productId={line.product_id}
                    productName={line.product_name}
                    sku={line.sku}
                    notes={line.notes}
                  />
                </td>
                <td
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums",
                    resolveDeltaColorClass(line.qty_delta),
                  )}
                >
                  {formatSignedQtyDelta(line.qty_delta)}
                  {uomSuffix}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                  {formatIdr(line.unit_cost)}
                </td>
                <td
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums",
                    resolveDeltaColorClass(line.value_impact),
                  )}
                >
                  {formatSignedIdr(line.value_impact)}
                </td>
              </tr>
            );
          })}
        </ErpTableShell>
      )}

      <ErpDetailNotesBlock title="Adjustment Notes" notes={adjustment.notes} />
    </ErpSplitFormSection>
  );
}
