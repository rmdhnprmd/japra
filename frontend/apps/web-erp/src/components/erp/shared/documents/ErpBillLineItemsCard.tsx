"use client";

import { Receipt } from "lucide-react";
import { ErpDocumentNotesCallout } from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpBillLineItemRow {
  id: string;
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
}

/**
 * Shared Supplier / AP Bill line-item breakdown table + notes callout.
 * Reused across Purchasing Bill detail and Finance AP Bill detail pages.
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
