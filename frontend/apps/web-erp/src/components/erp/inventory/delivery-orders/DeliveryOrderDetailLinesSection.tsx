"use client";

import type { DeliveryOrderDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import type { DeliveryOrderFulfillmentSummary } from "./deliveryOrderUtils";

export function DeliveryOrderDetailLinesSection({
  order,
  summary,
}: {
  order: DeliveryOrderDetailDto;
  summary: DeliveryOrderFulfillmentSummary;
}) {
  const itemWord = order.lines.length === 1 ? "item" : "items";
  const baseQtySummary = `${formatGroupedNumber(summary.dispatchedTotal)} dispatched`;
  const qtySummary =
    summary.backorderTotal > 0
      ? `${baseQtySummary} · ${formatGroupedNumber(summary.backorderTotal)} backorder`
      : baseQtySummary;

  return (
    <ErpSplitFormSection
      title="Dispatched Line Items"
      description="Outbound fulfillment quantities and moving-average unit cost snapshots posted to COGS."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {order.lines.length} {itemWord} · {qtySummary}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Requested</th>
            <th className="px-4 py-2.5 text-right">Dispatched</th>
            <th className="px-4 py-2.5 text-right">Backorder</th>
            <th className="px-4 py-2.5 text-right">Unit Cost</th>
            <th className="px-4 py-2.5 text-right">COGS Value</th>
          </tr>
        }
      >
        {order.lines.map((line) => {
          const lineCogs =
            (Number(line.dispatched_qty) || 0) * (Number(line.unit_cost_snapshot) || 0);

          return (
            <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
              <td className="px-4 py-3">
                <Link
                  href={`/inventory/products/${line.product_id}`}
                  className="font-medium text-ink transition-colors hover:text-accent hover:underline"
                >
                  {line.product_name ?? "Product"}
                </Link>
                {line.sku ? (
                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                    {line.sku}
                  </div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                {formatGroupedNumber(line.requested_qty)} {line.uom_name}
              </td>
              <td
                className={
                  line.dispatched_qty > 0
                    ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                    : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
                }
              >
                {formatGroupedNumber(line.dispatched_qty)} {line.uom_name}
              </td>
              <td
                className={
                  line.backorder_qty > 0
                    ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-danger-ink"
                    : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
                }
              >
                {line.backorder_qty > 0 ? formatGroupedNumber(line.backorder_qty) : "—"}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                {formatIdr(line.unit_cost_snapshot)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(lineCogs)}
              </td>
            </tr>
          );
        })}
      </ErpTableShell>

      <ErpDetailNotesBlock
        title="Dispatch & Logistics Notes"
        notes={order.notes}
      />
    </ErpSplitFormSection>
  );
}
