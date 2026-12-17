"use client";

import type { WorkspaceSubscriptionInvoiceDto } from "@japra/api-contract";
import { ExternalLink, FileText } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatIdr } from "@/lib/workspace/formatters";

interface BillingInvoicesTableProps {
  invoices: WorkspaceSubscriptionInvoiceDto[];
}

export function BillingInvoicesTable({ invoices }: BillingInvoicesTableProps) {
  return (
    <ErpFormSectionCard
      icon={FileText}
      iconClassName="text-accent"
      title="SaaS Subscription Invoices & e-Faktur"
      description="History of subscription charges, 11% PPN breakdowns, and direct Xendit payment links."
      actions={
        <ErpStatusBadge tone="surface" className="border-line bg-surface-2/70 font-medium">
          {invoices.length} Invoice{invoices.length === 1 ? "" : "s"}
        </ErpStatusBadge>
      }
    >
      {invoices.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-surface-2/40 px-4 py-4 text-xs text-muted">
          No SaaS subscription invoices have been issued for this workspace yet.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3.5 py-2.5">Invoice</th>
                <th className="px-3.5 py-2.5">Plan &amp; Period</th>
                <th className="px-3.5 py-2.5 text-right">Subtotal</th>
                <th className="px-3.5 py-2.5 text-right">PPN 11%</th>
                <th className="px-3.5 py-2.5 text-right">Total</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">e-Faktur / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoices.map((inv) => {
                const canPay =
                  (inv.status === "ISSUED" || inv.status === "OVERDUE") &&
                  Boolean(inv.xendit_invoice_url);

                return (
                  <tr key={inv.id} className="hover:bg-surface-2/30">
                    <td className="px-3.5 py-3">
                      <p className="font-mono font-medium text-ink">{inv.invoice_number}</p>
                      <p className="text-[11px] text-muted">Due {inv.due_date}</p>
                    </td>
                    <td className="px-3.5 py-3">
                      <p className="font-medium text-ink">
                        {inv.plan_code} · {inv.billing_cycle} ({inv.branch_count} br)
                      </p>
                      <p className="font-mono text-[11px] text-muted">
                        {inv.billing_period_start} → {inv.billing_period_end}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-ink">
                      {formatIdr(inv.subtotal_amount)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-muted">
                      {formatIdr(inv.tax_ppn_amount)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                      {formatIdr(inv.total_amount)}
                    </td>
                    <td className="px-3.5 py-3">
                      <ErpStatusBadge
                        tone={resolveErpStatusTone(
                          inv.status,
                          {
                            PAID: "mint",
                            ISSUED: "sky",
                            OVERDUE: "danger",
                            VOID: "surface",
                          },
                          "surface",
                        )}
                      >
                        {inv.status}
                      </ErpStatusBadge>
                    </td>
                    <td className="px-3.5 py-3">
                      {canPay && inv.xendit_invoice_url ? (
                        <a
                          href={inv.xendit_invoice_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 text-[11px] font-medium text-canvas"
                        >
                          <span>Pay Now</span>
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      ) : inv.efaktur_serial ? (
                        <span className="font-mono text-[11px] text-ink">{inv.efaktur_serial}</span>
                      ) : inv.paid_at ? (
                        <span className="text-[11px] text-muted">
                          Paid {new Date(inv.paid_at).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </ErpFormSectionCard>
  );
}
