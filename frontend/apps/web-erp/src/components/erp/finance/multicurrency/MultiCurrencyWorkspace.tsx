"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ExchangeRateRecord,
  FxRevaluationRunRecord,
  FxTransactionRecord,
  InterbranchConsolidationReportDto,
  MultiCurrencyOverviewDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  fetchExchangeRates,
  fetchFxRevaluations,
  fetchFxTransactions,
  fetchInterbranchConsolidation,
  fetchMultiCurrencyOverview,
  fetchTenantCurrencies,
} from "@/lib/workspace/client/multiCurrencyClient";
import { ConsolidationTab } from "./ConsolidationTab";
import { CurrenciesAndRatesTab } from "./CurrenciesAndRatesTab";
import { FxGainLossTab } from "./FxGainLossTab";

type TabKey = "rates" | "fx" | "consolidation";

export function MultiCurrencyWorkspace() {
  const { context } = useWorkspaceContext();
  const [tab, setTab] = useState<TabKey>("rates");
  const [overview, setOverview] = useState<MultiCurrencyOverviewDto | null>(null);
  const [currencies, setCurrencies] = useState<TenantCurrencyRecord[]>([]);
  const [rates, setRates] = useState<ExchangeRateRecord[]>([]);
  const [transactions, setTransactions] = useState<FxTransactionRecord[]>([]);
  const [revaluations, setRevaluations] = useState<FxRevaluationRunRecord[]>([]);
  const [consolidation, setConsolidation] = useState<InterbranchConsolidationReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branches = useMemo(
    () =>
      (context?.organization.business_units ?? []).flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: b.name })),
      ),
    [context],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, cur, rt, tx, rv, co] = await Promise.all([
        fetchMultiCurrencyOverview(),
        fetchTenantCurrencies(),
        fetchExchangeRates(),
        fetchFxTransactions(),
        fetchFxRevaluations(),
        fetchInterbranchConsolidation({ currency: "IDR" }),
      ]);
      setOverview(ov);
      setCurrencies(cur);
      setRates(rt);
      setTransactions(tx);
      setRevaluations(rv);
      setConsolidation(co);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Multi-Currency workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Multi-Currency & Inter-branch Consolidation</h1>
          <p className="text-sm text-slate-500">
            Exchange rates, PSAK 10 realized/unrealized FX gain-loss journals, and multi-branch consolidation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{notice}</div>
      )}

      {overview && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Active Currencies</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900">{overview.active_currencies_count}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Exchange Rates</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900">{overview.exchange_rates_count}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Open FX Positions</div>
            <div className="mt-1 text-2xl font-semibold text-amber-700">{overview.open_fx_positions_count}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Realized FX Net (IDR)</div>
            <div className={`mt-1 font-mono text-xl font-semibold ${overview.realized_fx_net_idr >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              Rp {overview.realized_fx_net_idr.toLocaleString("id-ID")}
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200">
        {(
          [
            ["rates", "Currencies & Exchange Rates"],
            ["fx", "FX Gain/Loss & Revaluation"],
            ["consolidation", "Inter-branch Consolidation"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === key
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
          Loading Multi-Currency & Consolidation workspace...
        </div>
      ) : tab === "rates" ? (
        <CurrenciesAndRatesTab
          currencies={currencies}
          rates={rates}
          onRefresh={loadAll}
          onNotice={setNotice}
          onError={setError}
        />
      ) : tab === "fx" ? (
        <FxGainLossTab
          branches={branches}
          transactions={transactions}
          revaluations={revaluations}
          onRefresh={loadAll}
          onNotice={setNotice}
          onError={setError}
        />
      ) : (
        <ConsolidationTab
          currencies={currencies}
          initialReport={consolidation}
          onError={setError}
        />
      )}
    </div>
  );
}
