"use client";

import { useState } from "react";
import type { FxDirection, FxRevaluationRunRecord, FxTransactionRecord } from "@japra/api-contract";
import { createFxTransaction, runFxRevaluation, settleFxTransaction } from "@/lib/workspace/client/multiCurrencyClient";

interface BranchOption {
  id: string;
  name: string;
}

interface Props {
  branches: BranchOption[];
  transactions: FxTransactionRecord[];
  revaluations: FxRevaluationRunRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function FxGainLossTab({ branches, transactions, revaluations, onRefresh, onNotice, onError }: Props) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [direction, setDirection] = useState<FxDirection>("AR");
  const [refCode, setRefCode] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [amount, setAmount] = useState("1000");
  const [bookingRate, setBookingRate] = useState("");
  const [settleRateById, setSettleRateById] = useState<Record<string, string>>({});
  const [revalCurrency, setRevalCurrency] = useState("USD");
  const [closingRate, setClosingRate] = useState("");
  const [busy, setBusy] = useState(false);

  const effectiveBranchId = branchId || branches[0]?.id || "";

  async function handleCreateTx(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveBranchId) return;
    setBusy(true);
    try {
      await createFxTransaction({
        branch_id: effectiveBranchId,
        direction,
        reference_code: refCode,
        counterparty_name: counterparty || undefined,
        currency_code: currency.toUpperCase(),
        foreign_amount: Number(amount),
        booking_rate: bookingRate ? Number(bookingRate) : undefined,
      });
      setRefCode("");
      onNotice("Foreign-currency exposure recorded.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create FX exposure.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSettle(txId: string) {
    setBusy(true);
    try {
      const rateStr = settleRateById[txId];
      const res = await settleFxTransaction(txId, { settlement_rate: rateStr ? Number(rateStr) : undefined });
      onNotice(`Settled (Realized FX: Rp ${res.realized_gain_loss_idr.toLocaleString("id-ID")}${res.journal_number ? ` · ${res.journal_number}` : ""}).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to settle FX transaction.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReval(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveBranchId) return;
    setBusy(true);
    try {
      const res = await runFxRevaluation({
        branch_id: effectiveBranchId,
        currency_code: revalCurrency.toUpperCase(),
        closing_rate: closingRate ? Number(closingRate) : undefined,
      });
      onNotice(`Revaluation posted (Unrealized FX: Rp ${res.unrealized_gain_loss_idr.toLocaleString("id-ID")}).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to run FX revaluation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={handleCreateTx} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Record Foreign-Currency AR/AP Position</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select value={effectiveBranchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={direction} onChange={(e) => setDirection(e.target.value as FxDirection)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              <option value="AR">AR (Receivable)</option>
              <option value="AP">AP (Payable)</option>
            </select>
            <input value={refCode} onChange={(e) => setRefCode(e.target.value)} placeholder="INV-USD-001" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" required />
            <input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Counterparty" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={3} placeholder="USD" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm uppercase" required />
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Foreign Amt" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" required />
            <input type="number" step="0.01" value={bookingRate} onChange={(e) => setBookingRate(e.target.value)} placeholder="Rate (auto)" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
            <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">Book Position</button>
          </div>
        </form>

        <form onSubmit={handleReval} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">Period-End FX Revaluation</h3>
          <div className="grid grid-cols-2 gap-2">
            <input value={revalCurrency} onChange={(e) => setRevalCurrency(e.target.value)} maxLength={3} placeholder="USD" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm uppercase" required />
            <input type="number" step="0.01" value={closingRate} onChange={(e) => setClosingRate(e.target.value)} placeholder="Closing rate" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            Post Unrealized Revaluation Journal
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">FX Exposure & Realized Settlement Ledger</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2">Ref / Party</th>
                <th className="py-2">Type</th>
                <th className="py-2 text-right">Foreign</th>
                <th className="py-2 text-right">Booking (IDR)</th>
                <th className="py-2 text-right">Realized Gain/Loss</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2 font-medium text-slate-900">{tx.reference_code} <span className="text-slate-400">{tx.counterparty_name ?? ""}</span></td>
                  <td className="py-2">{tx.direction}</td>
                  <td className="py-2 text-right font-mono">{tx.foreign_amount.toLocaleString("en-US")} {tx.currency_code}</td>
                  <td className="py-2 text-right font-mono">Rp {tx.booking_base_amount.toLocaleString("id-ID")}</td>
                  <td className={`py-2 text-right font-mono ${(tx.realized_gain_loss_idr ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {tx.realized_gain_loss_idr !== null ? `Rp ${tx.realized_gain_loss_idr.toLocaleString("id-ID")}` : "—"}
                  </td>
                  <td className="py-2 text-right">
                    {tx.status === "OPEN" ? (
                      <div className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          placeholder="Settle rate"
                          value={settleRateById[tx.id] ?? ""}
                          onChange={(e) => setSettleRateById((prev) => ({ ...prev, [tx.id]: e.target.value }))}
                          className="w-24 rounded border border-slate-200 px-1.5 py-0.5 text-xs"
                        />
                        <button type="button" disabled={busy} onClick={() => void handleSettle(tx.id)} className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-700">
                          Settle
                        </button>
                      </div>
                    ) : (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{tx.status}</span>
                    )}
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-slate-400">No FX transactions recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {revaluations.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Unrealized Revaluation History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2">As Of</th>
                  <th className="py-2">Branch</th>
                  <th className="py-2">Currency</th>
                  <th className="py-2 text-right">Closing Rate</th>
                  <th className="py-2 text-right">Unrealized FX (IDR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {revaluations.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 text-slate-600">{r.as_of_date}</td>
                    <td className="py-2 text-slate-700">{r.branch_name ?? r.branch_id}</td>
                    <td className="py-2 font-mono">{r.currency_code}</td>
                    <td className="py-2 text-right font-mono">{r.closing_rate.toLocaleString("id-ID")}</td>
                    <td className={`py-2 text-right font-mono font-medium ${r.unrealized_gain_loss_idr >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      Rp {r.unrealized_gain_loss_idr.toLocaleString("id-ID")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
