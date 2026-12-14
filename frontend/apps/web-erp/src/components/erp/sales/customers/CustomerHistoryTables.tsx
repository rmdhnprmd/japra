"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

const CUSTOMER_HISTORY_TONE_OVERRIDES = {
  ACCEPTED: "mint",
  CONVERTED: "mint",
  PARTIALLY_DELIVERED: "sky",
  DRAFT: "neutral",
} as const;

export function CustomerRecentOrdersTable({
  orders,
}: {
  orders: CustomerDetailDto["recent_orders"];
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={orders.length === 0}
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
      {orders.map((order) => (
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
  );
}

export function CustomerRecentInvoicesTable({
  invoices,
  canViewInvoices,
}: {
  invoices: CustomerDetailDto["recent_invoices"];
  canViewInvoices: boolean;
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={invoices.length === 0}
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
      {invoices.map((inv) => (
        <tr key={inv.id} className="transition-colors hover:bg-surface-2/40">
          <td className="px-4 py-3">
            {canViewInvoices ? (
              <Link
                href={`/sales/invoices/${inv.id}`}
                className="font-mono font-semibold text-accent hover:underline"
              >
                {inv.invoice_number}
              </Link>
            ) : (
              <span className="font-mono font-semibold text-ink">
                {inv.invoice_number}
              </span>
            )}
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
  );
}

export function CustomerRecentQuotationsTable({
  quotations,
}: {
  quotations: CustomerDetailDto["recent_quotations"];
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={quotations.length === 0}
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
      {quotations.map((q) => (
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
  );
}
