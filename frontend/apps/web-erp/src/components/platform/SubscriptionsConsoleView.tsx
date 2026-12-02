"use client";

import type { PlatformPurgeMonitorItemDto, PlatformSubscriptionInvoiceDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { fetchPlatformSubscriptions, updatePlatformInvoice } from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function SubscriptionsConsoleView() {
  const [invoices, setInvoices] = useState<PlatformSubscriptionInvoiceDto[]>([]);
  const [purgeMonitor, setPurgeMonitor] = useState<PlatformPurgeMonitorItemDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetchPlatformSubscriptions();
    if (res.ok && res.data) {
      setInvoices(res.data.invoices);
      setPurgeMonitor(res.data.purge_monitor);
    } else {
      setError(extractApiErrorMessage(res.data, "Failed to load subscriptions."));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function markPaid(invoiceId: string) {
    const res = await updatePlatformInvoice(invoiceId, { status: "PAID" });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to mark invoice paid."));
    else void loadData();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Subscriptions, SaaS Invoices & Purge Monitor</h1>
        <p className="text-xs text-muted">Track SaaS billing, PPN 11% e-Faktur serials, and Cold Storage 10-year archive schedules.</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">SaaS Invoices</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Tenant</th>
                <th className="px-3 py-2">Plan</th>
                <th className="px-3 py-2">Total (incl. PPN)</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-3 py-2 font-mono">{inv.invoice_number}</td>
                  <td className="px-3 py-2">{inv.tenant_legal_name}</td>
                  <td className="px-3 py-2 font-mono">{inv.plan_code}</td>
                  <td className="px-3 py-2 font-mono">Rp {inv.total_amount.toLocaleString("id-ID")}</td>
                  <td className="px-3 py-2 font-mono">{inv.status}</td>
                  <td className="px-3 py-2">
                    {inv.status !== "PAID" && inv.status !== "VOID" ? (
                      <button
                        type="button"
                        onClick={() => void markPaid(inv.id)}
                        className="rounded bg-ink px-2.5 py-1 text-[11px] text-canvas"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <span className="text-muted">{inv.efaktur_serial ?? "-"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Purge & Cold Storage Monitor</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Tenant</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Purge Scheduled</th>
                <th className="px-3 py-2">Archive Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {purgeMonitor.map((item) => (
                <tr key={item.tenant_id}>
                  <td className="px-3 py-2 font-medium">{item.legal_name}</td>
                  <td className="px-3 py-2 font-mono">{item.subscription_tier}</td>
                  <td className="px-3 py-2 font-mono">{item.status}</td>
                  <td className="px-3 py-2 font-mono">{item.purge_scheduled_at ?? "-"}</td>
                  <td className="px-3 py-2 font-mono">{item.cold_storage_archive_ref ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
