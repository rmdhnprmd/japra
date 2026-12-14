"use client";

import type { GrnDetailDto } from "@japra/api-contract";
import { PurchasingDetailNotesBlock } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

export { GrnDetailOverviewSection } from "@/components/erp/purchasing/grn/GrnDetailOverviewSection";
export { GrnDetailSidebar } from "@/components/erp/purchasing/grn/GrnDetailSidebar";

export interface GrnDetailTotals {
  received: number;
  damaged: number;
  inspected: number;
  value: number;
}

export function GrnDetailLinesSection({
  grn,
  totals,
}: {
  grn: GrnDetailDto;
  totals: GrnDetailTotals;
}) {
  const itemWord = grn.lines.length === 1 ? "item" : "items";
  const baseQtySummary = `${formatGroupedNumber(totals.received)} good`;
  const qtySummary =
    totals.damaged > 0
      ? `${baseQtySummary} · ${formatGroupedNumber(totals.damaged)} dmg`
      : baseQtySummary;

  return (
    <ErpSplitFormSection
      title="Received Line Items"
      description="Physical inspection quantities and unit cost valuation posted to inventory."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {grn.lines.length} {itemWord} · {qtySummary}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Good Qty</th>
            <th className="px-4 py-2.5 text-right">Damaged / RTV</th>
            <th className="px-4 py-2.5 text-right">Unit Cost</th>
            <th className="px-4 py-2.5 text-right">Line Value</th>
          </tr>
        }
      >
        {grn.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? "Product"}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td
              className={
                line.received_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {formatGroupedNumber(line.received_qty)} {line.uom_name}
            </td>
            <td
              className={
                line.damaged_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-amber)]"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.damaged_qty > 0 ? formatGroupedNumber(line.damaged_qty) : "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_cost)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <PurchasingDetailNotesBlock title="Inspection Notes" notes={grn.notes} />
    </ErpSplitFormSection>
  );
}
