"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import { Receipt } from "lucide-react";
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
import { formatIdr } from "@/lib/workspace/formatters";

export function buildSupplierBillMetaItems(bill: SupplierBillDetailDto): ErpDocumentMetaItem[] {
  return [
    {
      label: "Supplier",
      value: bill.supplier_name ?? "—",
      subvalue: bill.branch_name ?? undefined,
    },
    {
      label: "Linked PO",
      value: bill.purchase_order_id ? (
        <Link
          href={`/purchasing/orders/${bill.purchase_order_id}`}
          className="text-accent hover:underline"
        >
          {bill.po_number ?? bill.purchase_order_id}
        </Link>
      ) : (
        "Standalone Bill"
      ),
      mono: Boolean(bill.purchase_order_id),
    },
    {
      label: "Vendor & Tax Ref",
      value: bill.vendor_invoice_no ?? "No vendor ref",
      subvalue: bill.tax_invoice_no ? `Faktur Pajak: ${bill.tax_invoice_no}` : undefined,
      mono: true,
    },
    {
      label: "Due Date",
      value: bill.due_date ?? "—",
      subvalue: `Created by ${bill.created_by_name ?? "Staff"}`,
      mono: true,
    },
  ];
}

export function SupplierBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: SupplierBillDetailDto;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
}) {
  const auditEntries: ErpDocumentAuditEntry[] = [
    {
      label: "Created",
      actor: bill.created_by_name ?? "Staff",
      timestamp: bill.created_at,
    },
    ...(bill.verified_by_name || bill.verified_at
      ? [
          {
            label: "Verified (3-Way)",
            actor: bill.verified_by_name ?? "Verified",
            timestamp: bill.verified_at,
          },
        ]
      : []),
    ...(bill.approved_by_name || bill.approved_at
      ? [
          {
            label: "Approved",
            actor: bill.approved_by_name ?? "Approved",
            timestamp: bill.approved_at,
          },
        ]
      : []),
    ...(bill.paid_at || bill.last_payment_reference
      ? [
          {
            label: "Last Payment",
            actor: bill.last_payment_reference ?? bill.paid_by_name ?? "Settled",
            timestamp: bill.paid_at,
          },
        ]
      : []),
  ];

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="Payment & Totals"
        subtotal={subtotal}
        tax={taxAmount}
        total={bill.total_amount}
        extraRows={[
          { label: "Paid Amount", amount: bill.paid_amount, tone: "success" },
          { label: "Outstanding", amount: outstanding, tone: "emphasis" },
        ]}
      />
      <ErpDocumentAuditCard entries={auditEntries} timeline={bill.audit_timeline} />
    </>
  );
}

export function SupplierBillDetailLinesCard({ bill }: { bill: SupplierBillDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={Receipt}
        title={`Bill Line Items (${bill.lines.length})`}
        description="Billed items, unit prices, tax rates, and line totals."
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
            {bill.lines.map((line) => (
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

      {bill.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{bill.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
