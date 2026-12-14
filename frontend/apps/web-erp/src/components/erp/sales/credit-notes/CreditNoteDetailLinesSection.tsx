"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesDetailNotesBlock } from "@/components/erp/sales/shared/SalesDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  resolveReturnConditionBadgeTone,
  summarizeCreditNoteQuantities,
} from "./creditNoteUtils";

/**
 * Renders returned product line items and notes for a credit note detail view.
 */
export function CreditNoteDetailLinesSection({
  creditNote,
}: {
  creditNote: CreditNoteDetailDto;
}) {
  const qtySummary = summarizeCreditNoteQuantities(creditNote.lines);

  return (
    <ErpSplitFormSection
      title="Return Line Items"
      description="Returned products, inspection condition, quantities, and credited totals."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {creditNote.lines.length}{" "}
          {creditNote.lines.length === 1 ? "item" : "items"} ·{" "}
          {qtySummary.total} qty
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5">Condition</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {creditNote.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? line.product_id ?? "Line Adjustment"}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <ErpStatusBadge
                tone={resolveReturnConditionBadgeTone(line.return_condition)}
                shape="pill"
              >
                {formatEnumLabel(line.return_condition)}
              </ErpStatusBadge>
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.qty}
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

      <SalesDetailNotesBlock
        title="Credit Note Notes"
        notes={creditNote.notes}
      />
    </ErpSplitFormSection>
  );
}
