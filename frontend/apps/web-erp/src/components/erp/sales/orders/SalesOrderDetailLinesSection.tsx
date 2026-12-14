"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesDetailNotesBlock } from "@/components/erp/sales/shared/SalesDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { getSalesOrderQtyTotals } from "./salesOrderUtils";

export function SalesOrderDetailLinesSection({
  order,
}: {
  order: SalesOrderDetailDto;
}) {
  const totals = getSalesOrderQtyTotals(order);
  const isCancelled = order.status === "CANCELLED";
  const qtySummary = isCancelled
    ? `${totals.ordered} qty · Cancelled`
    : totals.delivered > 0
      ? `${totals.delivered}/${totals.ordered} delivered`
      : `${totals.ordered} qty`;

  return (
    <ErpSplitFormSection
      title="Order Line Items"
      description="Ordered, delivered, and remaining quantities with unit pricing."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {order.lines.length} {order.lines.length === 1 ? "item" : "items"} ·{" "}
          {qtySummary}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Ordered</th>
            <th className="px-4 py-2.5 text-right">Delivered</th>
            <th className="px-4 py-2.5 text-right">Remaining</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {order.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? line.product_id}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.ordered_qty} {line.uom_name}
            </td>
            <td
              className={
                line.delivered_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.delivered_qty}
            </td>
            <td
              className={
                !isCancelled && line.remaining_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {isCancelled ? "—" : line.remaining_qty}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <SalesDetailNotesBlock title="Order Notes" notes={order.notes} />
    </ErpSplitFormSection>
  );
}
