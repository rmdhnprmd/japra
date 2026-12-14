"use client";

import type { PurchaseOrderDetailDto } from "@japra/api-contract";
import { PurchasingDetailNotesBlock } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import { getPoQtyTotals } from "./PurchaseOrderDetailSidebar";

export { PurchaseOrderDetailOverviewSection } from "./PurchaseOrderDetailOverviewSection";
export { PurchaseOrderDetailSidebar } from "./PurchaseOrderDetailSidebar";

export function PurchaseOrderDetailLinesSection({
  order,
}: {
  order: PurchaseOrderDetailDto;
}) {
  const totals = getPoQtyTotals(order);
  const baseQtySummary =
    totals.received > 0
      ? `${totals.received}/${totals.ordered} received`
      : `${totals.ordered} qty`;
  const qtySummary =
    totals.damaged > 0 ? `${baseQtySummary} · ${totals.damaged} dmg` : baseQtySummary;

  return (
    <ErpSplitFormSection
      title="Order Line Items"
      description="Ordered, received, damaged, and remaining quantities with unit pricing."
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
            <th className="px-4 py-2.5 text-right">Received</th>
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
                line.received_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.received_qty}
              {(line.damaged_qty ?? 0) > 0 ? (
                <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                  ({line.damaged_qty} dmg)
                </span>
              ) : null}
            </td>
            <td
              className={
                line.remaining_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.remaining_qty}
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

      <PurchasingDetailNotesBlock title="Order Notes" notes={order.notes} />
    </ErpSplitFormSection>
  );
}
