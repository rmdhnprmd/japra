"use client";

import { Receipt } from "lucide-react";
import { ErpDocumentNotesCallout } from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

export interface ErpBillLineItemRow {
  id: string;
  purchase_order_line_id?: string | null;
  description: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

interface ErpBillLineItemsCardProps {
  lines: ErpBillLineItemRow[];
  notes?: string | null;
  title?: string;
  description?: string;
  notesTitle?: string;
}

/**
 * Quiet Luxury split-canvas line-item breakdown section + hairline notes block.
 * Shared across Purchasing Supplier Bill detail and Finance AP Bill detail pages.
 */
export function ErpBillLineItemsSection({
  lines,
  notes,
  title = "Bill Line Items",
  description = "Billed items, quantities, unit prices, PPN rates, and line totals.",
  notesTitle = "Verification Notes",
}: ErpBillLineItemsCardProps) {
  const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);

  return (
    <ErpSplitFormSection
      title={title}
      description={description}
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {lines.length} {lines.length === 1 ? "item" : "items"} ·{" "}
          {formatGroupedNumber(totalQty)} qty
        </span>
      }
    >
      <div className="space-y-2.5 sm:hidden">
        {lines.map((line) => (
          <div
            key={line.id}
            className="rounded-xl border border-line bg-surface p-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-ink">{line.description}</div>
                {line.purchase_order_line_id ? (
                  <div className="mt-0.5 text-[11px] text-muted">Linked to PO</div>
                ) : null}
              </div>
              <div className="shrink-0 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(line.line_total)}
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line/70 pt-2 font-mono text-[11px] tabular-nums text-muted">
              <span>
                {formatGroupedNumber(line.qty)} qty × {formatIdr(line.unit_price)}
              </span>
              <span>PPN {Math.round(line.tax_rate * 100)}%</span>
            </div>
          </div>
        ))}
      </div>

      <ErpTableShell
        className="hidden sm:block"
        isEmpty={lines.length === 0}
        emptyMessage="No bill line items recorded."
        head={
          <tr>
            <th className="px-4 py-2.5">Description</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Tax (PPN)</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">{line.description}</div>
              {line.purchase_order_line_id ? (
                <div className="mt-0.5 text-[11px] text-muted">Linked to PO</div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {formatGroupedNumber(line.qty)}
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

      <ErpDetailNotesBlock title={notesTitle} notes={notes} />
    </ErpSplitFormSection>
  );
}

/**
 * Shared Supplier / AP Bill line-item breakdown table + notes callout (card shell).
 */
export function ErpBillLineItemsCard({
  lines,
  notes,
  title,
  description = "Billed items, unit prices, tax rates, and line totals.",
}: ErpBillLineItemsCardProps) {
  return (
    <>
      <ErpFormSectionCard
        icon={Receipt}
        title={title ?? `Bill Line Items (${lines.length})`}
        description={description}
        headerBorder={false}
      >
        <div className="mt-3">
          <ErpTableShell
            head={
              <tr>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Unit Price</th>
                <th className="px-4 py-2.5 text-right">Tax Rate</th>
                <th className="px-4 py-2.5 text-right">Line Total</th>
              </tr>
            }
          >
            {lines.map((line) => (
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3 font-medium text-ink">{line.description}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.qty}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {Math.round(line.tax_rate * 100)}%
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </div>
      </ErpFormSectionCard>

      <ErpDocumentNotesCallout notes={notes} />
    </>
  );
}
