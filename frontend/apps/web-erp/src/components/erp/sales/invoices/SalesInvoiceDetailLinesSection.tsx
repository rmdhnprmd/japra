"use client";

import type { SalesInvoiceDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesDetailNotesBlock } from "@/components/erp/sales/shared/SalesDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { summarizeSalesInvoiceQuantities } from "./salesInvoiceUtils";

export function SalesInvoiceDetailLinesSection({
  invoice,
}: {
  invoice: SalesInvoiceDetailDto;
}) {
  const totalQty = summarizeSalesInvoiceQuantities(invoice.lines);

  return (
    <ErpSplitFormSection
      title="Invoice Line Items"
      description="Billed products, quantities, unit prices, tax rates, and line totals."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {invoice.lines.length}{" "}
          {invoice.lines.length === 1 ? "item" : "items"} · {totalQty} qty
        </span>
      }
    >
      <div className="space-y-2.5 sm:hidden">
        {invoice.lines.map((line) => (
          <div
            key={line.id}
            className="rounded-xl border border-line bg-surface p-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-ink">
                  {line.description || line.product_name || "Item"}
                </div>
                {line.sku ? (
                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                    {line.sku}
                  </div>
                ) : null}
              </div>
              <div className="shrink-0 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(line.line_total)}
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line/70 pt-2 font-mono text-[11px] tabular-nums text-muted">
              <span>
                {line.qty} {line.uom_name ?? "qty"} ×{" "}
                {formatIdr(line.unit_price)}
              </span>
              <span>Tax {Math.round(line.tax_rate * 100)}%</span>
            </div>
          </div>
        ))}
      </div>

      <ErpTableShell
        className="hidden sm:block"
        head={
          <tr>
            <th className="px-4 py-2.5">Description</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {invoice.lines.map((line) => (
          <tr
            key={line.id}
            className="transition-colors hover:bg-surface-2/30"
          >
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.description || line.product_name || "Item"}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.qty}
              {line.uom_name ? (
                <span className="ml-1 text-xs text-muted">{line.uom_name}</span>
              ) : null}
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

      <SalesDetailNotesBlock title="Invoice Notes" notes={invoice.notes} />
    </ErpSplitFormSection>
  );
}
