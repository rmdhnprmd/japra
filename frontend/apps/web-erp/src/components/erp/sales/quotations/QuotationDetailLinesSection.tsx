"use client";

import type { SalesQuotationDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesDetailNotesBlock } from "@/components/erp/sales/shared/SalesDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { getTotalQuotationLineQty } from "./quotationDetailUtils";

export function QuotationDetailLinesSection({
  quotation,
}: {
  quotation: SalesQuotationDetailDto;
}) {
  const totalQty = getTotalQuotationLineQty(quotation);

  return (
    <ErpSplitFormSection
      title="Quotation Line Items"
      description="Quoted products, quantities, discounts, tax rates, and line totals."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {quotation.lines.length} {quotation.lines.length === 1 ? "item" : "items"} ·{" "}
          {totalQty} qty
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Discount</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {quotation.lines.map((line) => (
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
              {line.qty} {line.uom_name}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {line.discount_amount > 0 ? `−${formatIdr(line.discount_amount)}` : "—"}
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

      <SalesDetailNotesBlock title="Quotation Notes" notes={quotation.notes} />
    </ErpSplitFormSection>
  );
}
