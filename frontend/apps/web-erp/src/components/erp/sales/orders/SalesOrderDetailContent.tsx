"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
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

export function buildSalesOrderMetaItems(order: SalesOrderDetailDto | null): ErpDocumentMetaItem[] {
  if (!order) return [];
  return [
    {
      label: "Customer",
      value: order.customer_name ?? "—",
      subvalue: order.customer_code ?? undefined,
    },
    {
      label: "Branch",
      value: order.branch_name ?? "—",
    },
    {
      label: "Payment Terms",
      value: order.payment_terms_type,
      subvalue: order.has_special_discount
        ? "Special Discount Requested"
        : `Credit Limit: ${formatIdr(order.customer_credit_limit)}`,
      mono: true,
    },
    {
      label: "Source Quotation",
      value: order.sales_quotation_id ? (
        <Link
          href={`/sales/quotations/${order.sales_quotation_id}`}
          className="text-accent hover:underline"
        >
          {order.quotation_number ?? "View Quotation"}
        </Link>
      ) : (
        "Direct Sales Order"
      ),
      mono: Boolean(order.sales_quotation_id),
    },
  ];
}

function buildSalesOrderAuditEntries(order: SalesOrderDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: order.created_by_name ?? "Sales Staff",
      timestamp: order.created_at,
    },
    ...(order.submitted_at
      ? [
          {
            label: "Submitted",
            actor: order.created_by_name ?? "Sales Staff",
            timestamp: order.submitted_at,
          },
        ]
      : []),
    ...(order.approved_by_name || order.confirmed_at
      ? [
          {
            label: "Confirmed / Approved",
            actor: order.approved_by_name ?? "Confirmed",
            timestamp: order.confirmed_at,
          },
        ]
      : []),
  ];
}

export function SalesOrderDetailSidebar({
  order,
  subtotal,
  taxAmount,
}: {
  order: SalesOrderDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        subtotal={subtotal}
        discount={order.discount_amount}
        tax={taxAmount}
        total={order.total_amount}
      />
      <ErpDocumentAuditCard
        entries={buildSalesOrderAuditEntries(order)}
        timeline={order.audit_timeline}
      />
    </>
  );
}

export function SalesOrderDetailLinesCard({ order }: { order: SalesOrderDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={FileText}
        title={`Order Line Items (${order.lines.length})`}
        description="Ordered, delivered, and remaining quantities with unit pricing."
        headerBorder={false}
      >
        <div className="mt-3">
          <ErpTableShell
            head={
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Ordered</th>
                <th className="px-4 py-2.5 text-right">Delivered</th>
                <th className="px-4 py-2.5 text-right">Remaining</th>
                <th className="px-4 py-2.5 text-right">Unit Price</th>
                <th className="px-4 py-2.5 text-right">Line Total</th>
              </tr>
            }
          >
            {order.lines.map((line) => (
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
                  {line.ordered_qty} {line.uom_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                  {line.delivered_qty}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {line.remaining_qty}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </div>
      </ErpFormSectionCard>

      {order.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{order.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
