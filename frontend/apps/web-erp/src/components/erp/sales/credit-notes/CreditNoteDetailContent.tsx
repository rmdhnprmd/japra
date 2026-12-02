"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function buildCreditNoteMetaItems(
  creditNote: CreditNoteDetailDto | null,
  needsPhysicalReceipt: boolean,
): ErpDocumentMetaItem[] {
  if (!creditNote) return [];
  return [
    {
      label: "Customer",
      value: creditNote.customer_name ?? "—",
      subvalue: creditNote.branch_name ?? undefined,
    },
    {
      label: "Source Invoice",
      value: (
        <Link
          href={`/sales/invoices/${creditNote.sales_invoice_id}`}
          className="text-accent hover:underline"
        >
          {creditNote.invoice_number ?? creditNote.sales_invoice_id}
        </Link>
      ),
      mono: true,
    },
    {
      label: "Return Type",
      value: needsPhysicalReceipt ? "Physical Goods Return" : "Price Adjustment",
    },
    {
      label: "Reason",
      value: creditNote.reason || "—",
    },
  ];
}

function buildCreditNoteAuditEntries(creditNote: CreditNoteDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: creditNote.created_by_name ?? "Sales Staff",
      timestamp: creditNote.created_at,
    },
    ...(creditNote.approved_by_name
      ? [{ label: "Approved", actor: creditNote.approved_by_name }]
      : []),
    ...(creditNote.return_received_at || creditNote.return_received_by_name
      ? [
          {
            label: "Return Received",
            actor: creditNote.return_received_by_name ?? "Warehouse",
            timestamp: creditNote.return_received_at,
          },
        ]
      : []),
    ...(creditNote.posted_at || creditNote.posted_by_name
      ? [
          {
            label: "Posted to Finance",
            actor: creditNote.posted_by_name ?? "Accountant",
            timestamp: creditNote.posted_at,
          },
        ]
      : []),
  ];
}

export function CreditNoteDetailSidebar({
  creditNote,
  subtotal,
  taxAmount,
}: {
  creditNote: CreditNoteDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Credit Note Totals"
        subtotal={subtotal}
        tax={taxAmount}
        total={creditNote.total_amount}
      />
      <ErpDocumentAuditCard
        entries={buildCreditNoteAuditEntries(creditNote)}
        timeline={creditNote.audit_timeline}
      />
    </>
  );
}

export function CreditNoteDetailLinesCard({ creditNote }: { creditNote: CreditNoteDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={RotateCcw}
        title={`Return Line Items (${creditNote.lines.length})`}
        description="Returned products, inspection condition, quantities, and credited totals."
        headerBorder={false}
      >
        <div className="mt-3">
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
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">
                    {line.product_name ?? line.product_id ?? "Line Adjustment"}
                  </div>
                  {line.sku ? (
                    <div className="font-mono text-[11px] text-muted">{line.sku}</div>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                  {formatEnumLabel(line.return_condition)}
                </td>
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

      {creditNote.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{creditNote.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
