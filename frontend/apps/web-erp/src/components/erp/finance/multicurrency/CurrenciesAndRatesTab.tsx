"use client";

import { useState } from "react";
import type { ExchangeRateRecord, ExchangeRateSource, TenantCurrencyRecord } from "@japra/api-contract";
import { upsertExchangeRate, upsertTenantCurrency } from "@/lib/workspace/client/multiCurrencyClient";

interface Props {
  currencies: TenantCurrencyRecord[];
  rates: ExchangeRateRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CurrenciesAndRatesTab({ currencies, rates, onRefresh, onNotice, onError }: Props) {
  const [code, setCode] = useState("USD");
  const [name, setName] = useState("US Dollar");
  const [symbol, setSymbol] = useState("$");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [rateValue, setRateValue] = useState("15800");
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState<ExchangeRateSource>("BI_JISDOR");
  const [saving, setSaving] = useState(false);

  async function handleAddCurrency(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertTenantCurrency({ currency_code: code.toUpperCase(), name, symbol, decimal_places: 2 });
      onNotice(`Currency ${code.toUpperCase()} saved.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save currency.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddRate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertExchangeRate({
        from_currency: fromCurrency.toUpperCase(),
        to_currency: "IDR",
        rate: Number(rateValue),
        effective_date: effectiveDate,
        source,
      });
      onNotice(`Exchange rate ${fromCurrency.toUpperCase()}/IDR saved.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save exchange rate.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">Active Workspace Currencies</h3>
        <form onSubmit={handleAddCurrency} className="grid grid-cols-4 gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={3} placeholder="USD" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm uppercase" required />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="US Dollar" className="col-span-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" required />
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="$" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
          <button type="submit" disabled={saving} className="col-span-4 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
            Save Currency
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2">Code</th>
                <th className="py-2">Name</th>
                <th className="py-2 text-right">Latest Rate (IDR)</th>
                <th className="py-2 text-right">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currencies.map((c) => (
                <tr key={c.currency_code}>
                  <td className="py-2 font-mono font-semibold text-slate-900">{c.currency_code}</td>
                  <td className="py-2 text-slate-700">{c.name} ({c.symbol})</td>
                  <td className="py-2 text-right font-mono text-slate-700">
                    {c.latest_rate_to_idr !== null ? c.latest_rate_to_idr.toLocaleString("id-ID") : "—"}
                  </td>
                  <td className="py-2 text-right">
                    <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${c.is_base ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-700"}`}>
                      {c.is_base ? "Base" : "Foreign"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">Effective-Dated Exchange Rates (to IDR)</h3>
        <form onSubmit={handleAddRate} className="grid grid-cols-2 gap-2">
          <input value={fromCurrency} onChange={(e) => setFromCurrency(e.target.value)} maxLength={3} placeholder="USD" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm uppercase" required />
          <input type="number" step="0.0001" value={rateValue} onChange={(e) => setRateValue(e.target.value)} placeholder="15800" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" required />
          <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" required />
          <select value={source} onChange={(e) => setSource(e.target.value as ExchangeRateSource)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
            <option value="BI_JISDOR">BI JISDOR</option>
            <option value="MANUAL">Manual</option>
            <option value="API">API Feed</option>
          </select>
          <button type="submit" disabled={saving} className="col-span-2 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Exchange Rate
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2">Date</th>
                <th className="py-2">Pair</th>
                <th className="py-2 text-right">Rate</th>
                <th className="py-2 text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rates.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 text-slate-600">{r.effective_date}</td>
                  <td className="py-2 font-mono font-medium text-slate-900">{r.from_currency}/{r.to_currency}</td>
                  <td className="py-2 text-right font-mono text-slate-900">{r.rate.toLocaleString("id-ID")}</td>
                  <td className="py-2 text-right text-slate-500">{r.source}</td>
                </tr>
              ))}
              {rates.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">No exchange rates recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
