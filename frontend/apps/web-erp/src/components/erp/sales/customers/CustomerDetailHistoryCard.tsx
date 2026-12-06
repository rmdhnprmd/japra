"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { useState } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

type HistoryTab = "orders" | "invoices" | "quotations";

const CUSTOMER_HISTORY_TONE_OVERRIDES = {
  ACCEPTED: "mint",
  CONVERTED: "mint",
  PARTIALLY_DELIVERED: "sky",
  DRAFT: "neutral",
} as const;

/**
 * Tabbed transaction history section showing recent Sales Orders, Invoices, and Quotations
 * inside the unboxed Quiet Luxury split detail canvas.
 */
export function CustomerDetailHistoryCard({
  customer,
}: {
  customer: CustomerDetailDto;
}) {
  const [activeTab, setActiveTab] = useState<HistoryTab>("orders");

  return (
    <ErpSplitFormSection
      title="Recent Sales Transactions"
      description="Latest sales orders, invoices, and quotations linked to this customer."
      actions={
        <InlineButtonTabBar<HistoryTab>
          ariaLabel="Customer transaction history"
          activeKey={activeTab}
          onChange={setActiveTab}
          size="sm"
          tone="surface"
          items={[
            {
              key: "orders",
              label: "Sales Orders",
              count: customer.summary.orders_count,
            },
            {
              key: "invoices",
              label: "Invoices",
              count: customer.summary.invoices_count,
            },
            {
              key: "quotations",
              label: "Quotations",
              count: customer.summary.quotations_count,
            },
          ]}
        />
      }
    >
      {activeTab === "orders" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={customer.recent_orders.length === 0}
          emptyMessage="No sales orders recorded for this customer yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Order</th>
              <th className="px-4 py-2.5">Terms</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Date</th>
            </tr>
          }
        >
          {customer.recent_orders.map((order) => (
            <tr key={order.id} className="transition-colors hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <Link
                  href={`/sales/orders/${order.id}`}
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {order.so_number}
                </Link>
                {order.branch_name ? (
                  <p className="mt-0.5 text-[11px] text-muted">{order.branch_name}</p>
                ) : null}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted">
                {order.payment_terms_type}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(order.total_amount)}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge
                  tone={resolveErpStatusTone(order.status, CUSTOMER_HISTORY_TONE_OVERRIDES)}
                >
                  {formatEnumLabel(order.status)}
                </ErpStatusBadge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                {formatDateId(order.created_at)}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      ) : null}

      {activeTab === "invoices" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={customer.recent_invoices.length === 0}
          emptyMessage="No sales invoices recorded for this customer yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Invoice</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5 text-right">Paid</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Due Date</th>
            </tr>
          }
        >
          {customer.recent_invoices.map((inv) => (
            <tr key={inv.id} className="transition-colors hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <Link
                  href={`/sales/invoices/${inv.id}`}
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {inv.invoice_number}
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(inv.total_amount)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                {formatIdr(inv.paid_amount)}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge
                  tone={resolveErpStatusTone(inv.status, CUSTOMER_HISTORY_TONE_OVERRIDES)}
                >
                  {formatEnumLabel(inv.status)}
                </ErpStatusBadge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                {formatDateId(inv.due_date)}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      ) : null}

      {activeTab === "quotations" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={customer.recent_quotations.length === 0}
          emptyMessage="No sales quotations recorded for this customer yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Quotation</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Valid Until</th>
            </tr>
          }
        >
          {customer.recent_quotations.map((q) => (
            <tr key={q.id} className="transition-colors hover:bg-surface-2/40">
              <td className="px-4 py-3">
                <Link
                  href={`/sales/quotations/${q.id}`}
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {q.quotation_number}
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(q.total_amount)}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge
                  tone={resolveErpStatusTone(q.status, CUSTOMER_HISTORY_TONE_OVERRIDES)}
                >
                  {formatEnumLabel(q.status)}
                </ErpStatusBadge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                {formatDateId(q.valid_until)}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      ) : null}
    </ErpSplitFormSection>
  );
}
