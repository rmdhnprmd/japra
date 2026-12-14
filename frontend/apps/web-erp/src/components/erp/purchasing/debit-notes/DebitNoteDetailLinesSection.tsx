"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { PurchasingDetailNotesBlock } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

export function DebitNoteDetailLinesSection({
  debitNote,
}: {
  debitNote: DebitNoteDetailDto;
}) {
  const totalQty = debitNote.lines.reduce((sum, l) => sum + l.qty, 0);

  return (
    <ErpSplitFormSection
      title="Debit Note Line Items"
      description="Returned goods or vendor price adjustments with quantities, unit prices, and PPN."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {debitNote.lines.length}{" "}
          {debitNote.lines.length === 1 ? "item" : "items"} ·{" "}
          {formatGroupedNumber(totalQty)} qty
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Item / Description</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {debitNote.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">{line.description}</div>
              {line.sku || line.product_name ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {[line.sku, line.product_name].filter(Boolean).join(" · ")}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {formatGroupedNumber(line.qty)}
              {line.uom ? ` ${line.uom}` : ""}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {Math.round(line.tax_rate * 100)}%
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <PurchasingDetailNotesBlock
        title="Debit Note Notes"
        notes={debitNote.notes}
      />
    </ErpSplitFormSection>
  );
}
