"use client";

import { useState } from "react";
import type {
  CrmLoyaltyAccountRecord,
  CrmLoyaltyEntryType,
  CrmLoyaltyLedgerRecord,
  CustomerDto,
} from "@japra/api-contract";
import { mutateLoyaltyPoints } from "@/lib/workspace/client/crmClient";

interface Props {
  accounts: CrmLoyaltyAccountRecord[];
  ledger: CrmLoyaltyLedgerRecord[];
  customers: CustomerDto[];
  activeBranchId?: string;
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function LoyaltyAccountsTab({
  accounts,
  ledger,
  customers,
  activeBranchId,
  onRefresh,
  onError,
}: Props) {
  const [customerId, setCustomerId] = useState("");
  const [entryType, setEntryType] = useState<CrmLoyaltyEntryType>("EARN");
  const [points, setPoints] = useState("");
  const [orderAmount, setOrderAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      onError("Please select a customer first.");
      return;
    }
    setSubmitting(true);
    try {
      await mutateLoyaltyPoints({
        customer_id: customerId,
        branch_id: activeBranchId,
        entry_type: entryType,
        points: points ? Number(points) : undefined,
        order_amount: orderAmount ? Number(orderAmount) : undefined,
        source_type: "MANUAL",
        notes: notes || undefined,
      });
      setPoints("");
      setOrderAmount("");
      setNotes("");
      await onRefresh(`Loyalty ${entryType} recorded successfully.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to update loyalty points.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Earn / Redeem / Adjust Points</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
            required
          >
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
          <select
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as CrmLoyaltyEntryType)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="EARN">Earn</option>
            <option value="REDEEM">Redeem</option>
            <option value="ADJUST_ADD">Adjust (+)</option>
            <option value="ADJUST_DEDUCT">Adjust (-)</option>
          </select>
          <input
            type="number"
            min={0}
            placeholder="Order IDR (auto pts)"
            value={orderAmount}
            onChange={(e) => setOrderAmount(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            placeholder="Explicit points"
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Post Points"}
          </button>
        </div>
        <input
          type="text"
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3 text-right">Points Balance</th>
              <th className="px-4 py-3 text-right">Lifetime Spend</th>
              <th className="px-4 py-3 text-right">Est. Value (IDR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {accounts.map((acc) => (
              <tr key={acc.id}>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {acc.customer_name} <span className="text-xs text-slate-500">({acc.customer_code})</span>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    {acc.tier_name ?? "Standard"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{acc.points_balance.toLocaleString("id-ID")}</td>
                <td className="px-4 py-3 text-right tabular-nums">Rp {acc.lifetime_spend.toLocaleString("id-ID")}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  Rp {(acc.points_balance * acc.point_value_idr).toLocaleString("id-ID")}
                </td>
              </tr>
            ))}
            {accounts.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No loyalty accounts enrolled yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">
          Recent Points Ledger (PSAK 72 Audit Trail)
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Customer</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5 text-right">Delta</th>
              <th className="px-4 py-2.5 text-right">Balance</th>
              <th className="px-4 py-2.5 text-right">Value (IDR)</th>
              <th className="px-4 py-2.5">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ledger.slice(0, 15).map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-2.5">{row.customer_name}</td>
                <td className="px-4 py-2.5 text-xs font-semibold">{row.entry_type}</td>
                <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${row.points_delta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {row.points_delta >= 0 ? `+${row.points_delta}` : row.points_delta}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{row.balance_after}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">Rp {row.monetary_value.toLocaleString("id-ID")}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{row.notes ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
