"use client";

import { useState } from "react";
import type { InterbranchConsolidationReportDto, TenantCurrencyRecord } from "@japra/api-contract";
import { fetchInterbranchConsolidation } from "@/lib/workspace/client/multiCurrencyClient";

interface Props {
  currencies: TenantCurrencyRecord[];
  initialReport: InterbranchConsolidationReportDto | null;
  onError: (msg: string) => void;
}

export function ConsolidationTab({ currencies, initialReport, onError }: Props) {
  const [report, setReport] = useState<InterbranchConsolidationReportDto | null>(initialReport);
  const [currency, setCurrency] = useState(initialReport?.presentation_currency ?? "IDR");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const next = await fetchInterbranchConsolidation({
        currency,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setReport(next);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to generate consolidation report.");
    } finally {
      setLoading(false);
    }
  }

  const activeReport = report ?? initialReport;
  const code = activeReport?.presentation_currency ?? "IDR";
  const fmt = (n: number) => `${code} ${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">
      <form onSubmit={handleRun} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <label className="block text-xs font-medium text-slate-600">Presentation Currency</label>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
            {currencies.map((c) => <option key={c.currency_code} value={c.currency_code}>{c.currency_code} — {c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">From Date</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">To Date</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm" />
        </div>
        <button type="submit" disabled={loading} className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
          {loading ? "Translating..." : "Translate & Consolidate"}
        </button>
      </form>

      {activeReport && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Consolidated Revenue</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900">{fmt(activeReport.consolidated_summary.total_revenue)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Consolidated Net Profit</div>
              <div className="mt-1 font-mono text-lg font-semibold text-emerald-700">{fmt(activeReport.consolidated_summary.net_profit)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Assets (Eliminated)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900">{fmt(activeReport.consolidated_summary.total_assets)}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Translation Rate / TB</div>
              <div className="mt-1 font-mono text-sm font-semibold text-indigo-700">
                1 {code} = Rp {activeReport.idr_per_presentation_unit.toLocaleString("id-ID")}
              </div>
              <div className="text-[11px] text-slate-500">
                {activeReport.consolidated_summary.trial_balance_is_balanced ? "Trial Balance Balanced" : "Check Imbalance"}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Branch Breakdown ({activeReport.branch_count} Branches)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-slate-500">
                  <tr>
                    <th className="py-2">Branch</th>
                    <th className="py-2 text-right">Revenue</th>
                    <th className="py-2 text-right">COGS</th>
                    <th className="py-2 text-right">Expenses</th>
                    <th className="py-2 text-right">Net Profit</th>
                    <th className="py-2 text-right">Total Assets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeReport.branches.map((b) => (
                    <tr key={b.branch_id}>
                      <td className="py-2 font-medium text-slate-900">{b.branch_name}</td>
                      <td className="py-2 text-right font-mono">{fmt(b.revenue)}</td>
                      <td className="py-2 text-right font-mono">{fmt(b.cogs)}</td>
                      <td className="py-2 text-right font-mono">{fmt(b.expenses)}</td>
                      <td className="py-2 text-right font-mono font-semibold text-slate-900">{fmt(b.net_profit)}</td>
                      <td className="py-2 text-right font-mono">{fmt(b.total_assets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {activeReport.eliminated_interbranch_accounts.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-900">
                Eliminated Inter-branch Clearing Accounts (1190 / 2190)
              </h3>
              <div className="space-y-1 text-xs text-amber-900">
                {activeReport.eliminated_interbranch_accounts.map((acc) => (
                  <div key={acc.coa_code} className="flex justify-between font-mono">
                    <span>{acc.coa_code} — {acc.coa_name}</span>
                    <span>Dr {fmt(acc.debit)} / Cr {fmt(acc.credit)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
