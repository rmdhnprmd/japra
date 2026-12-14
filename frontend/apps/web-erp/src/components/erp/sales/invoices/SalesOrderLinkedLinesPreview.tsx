"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

/**
 * Quiet-luxury read-only hairline table of confirmed Sales Order lines shown
 * when billing directly from a Sales Order.
 */
export function SalesOrderLinkedLinesPreview({
  selectedOrder,
}: {
  selectedOrder: SalesOrderDto;
}) {
  const totalQty = selectedOrder.lines.reduce(
    (sum, line) => sum + (Number(line.ordered_qty) || 0),
    0,
  );

  return (
    <ErpSplitFormSection
      title="Confirmed Order Lines"
      description="Billed automatically from the selected Sales Order upon issuance."
      actions={
        <span className="font-mono text-[11.5px] font-medium text-muted tabular-nums">
          {selectedOrder.lines.length}{" "}
          {selectedOrder.lines.length === 1 ? "item" : "items"} ·{" "}
          {formatGroupedNumber(totalQty)} qty
        </span>
      }
    >
      <div className="overflow-x-auto border-y border-line/80">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line/80 text-[11px] font-medium text-muted">
              <th className="py-2.5 pr-3 font-medium">Item / SKU</th>
              <th className="py-2.5 px-3 text-right font-medium">Qty</th>
              <th className="py-2.5 px-3 text-right font-medium">Unit Price</th>
              <th className="py-2.5 px-3 text-right font-medium">PPN</th>
              <th className="py-2.5 pl-3 text-right font-medium">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {selectedOrder.lines.map((line, index) => (
              <tr key={line.id} className="align-top">
                <td className="py-3 pr-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent tabular-nums">
                      #{index + 1}
                    </span>
                    <span className="font-medium text-ink">
                      {line.product_name ?? "Sales Order Item"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
                    {line.sku ? (
                      <span className="font-mono">{line.sku}</span>
                    ) : null}
                    {line.discount_amount > 0 ? (
                      <span className="font-mono text-danger-ink tabular-nums">
                        Discount −{formatIdr(line.discount_amount)}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-mono text-ink tabular-nums whitespace-nowrap">
                  {formatGroupedNumber(line.ordered_qty)}{" "}
                  <span className="text-[11px] text-muted">{line.uom_name}</span>
                </td>
                <td className="py-3 px-3 text-right font-mono text-ink tabular-nums whitespace-nowrap">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-muted tabular-nums whitespace-nowrap">
                  {Math.round(line.tax_rate * 100)}%
                </td>
                <td className="py-3 pl-3 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ErpSplitFormSection>
  );
}
