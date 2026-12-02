"use client";

import type { SalesQuotationDetailDto } from "@japra/api-contract";
import { FileText } from "lucide-react";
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

export function buildQuotationMetaItems(
  quotation: SalesQuotationDetailDto | null,
): ErpDocumentMetaItem[] {
  if (!quotation) return [];
  return [
    {
      label: "Customer",
      value: quotation.customer_name ?? "—",
      subvalue: quotation.customer_code ?? undefined,
    },
    {
      label: "Branch",
      value: quotation.branch_name ?? "—",
    },
    {
      label: "Valid Until",
      value: quotation.valid_until ?? "—",
      mono: true,
    },
    {
      label: "Converted Order",
      value: quotation.converted_sales_order_id ? (
        <Link
          href={`/sales/orders/${quotation.converted_sales_order_id}`}
          className="text-accent hover:underline"
        >
          View Sales Order
        </Link>
      ) : (
        "Not converted yet"
      ),
    },
  ];
}

function buildQuotationAuditEntries(quotation: SalesQuotationDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: quotation.created_by_name ?? "Sales Staff",
      timestamp: quotation.created_at,
    },
    ...(quotation.sent_at
      ? [{ label: "Sent to Customer", actor: "Sales", timestamp: quotation.sent_at }]
      : []),
    ...(quotation.last_emailed_at
      ? [
          {
            label: "Last Emailed",
            actor: quotation.last_emailed_to ?? "Customer",
            timestamp: quotation.last_emailed_at,
          },
        ]
      : []),
    ...(quotation.last_whatsapp_sent_at
      ? [
          {
            label: "Last WhatsApp",
            actor: quotation.last_whatsapp_sent_to ?? "Customer",
            timestamp: quotation.last_whatsapp_sent_at,
          },
        ]
      : []),
  ];
}

export function QuotationDetailSidebar({
  quotation,
  subtotal,
  discountTotal,
  taxAmount,
}: {
  quotation: SalesQuotationDetailDto;
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
}) {
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        subtotal={subtotal}
        discount={discountTotal}
        tax={taxAmount}
        total={quotation.total_amount}
      />
      <ErpDocumentAuditCard entries={buildQuotationAuditEntries(quotation)} />
    </>
  );
}

export function QuotationDetailLinesCard({ quotation }: { quotation: SalesQuotationDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={FileText}
        title={`Quotation Line Items (${quotation.lines.length})`}
        description="Quoted products, quantities, discounts, tax rates, and line totals."
        headerBorder={false}
      >
        <div className="mt-3">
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
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">
                    {line.product_name ?? line.product_id}
                  </div>
                  {line.sku ? (
                    <div className="font-mono text-[11px] text-muted">{line.sku}</div>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.qty} {line.uom_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.discount_amount)}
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

      {quotation.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{quotation.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
