"use client";

import { useState } from "react";
import type { CrmLoyaltyTierRecord } from "@japra/api-contract";
import { createLoyaltyTier } from "@/lib/workspace/client/crmClient";

interface Props {
  tiers: CrmLoyaltyTierRecord[];
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function LoyaltyTiersTab({ tiers, onRefresh, onError }: Props) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [minSpend, setMinSpend] = useState("0");
  const [minPoints, setMinPoints] = useState("0");
  const [earnRate, setEarnRate] = useState("1");
  const [pointValue, setPointValue] = useState("100");
  const [discountPct, setDiscountPct] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createLoyaltyTier({
        code,
        name,
        min_lifetime_spend: Number(minSpend) || 0,
        min_points: Number(minPoints) || 0,
        earn_rate_per_10k: Number(earnRate) || 1,
        point_value_idr: Number(pointValue) || 100,
        discount_pct: Number(discountPct) || 0,
        sort_order: tiers.length + 1,
      });
      setCode("");
      setName("");
      await onRefresh(`Tier ${code.toUpperCase()} created.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create tier.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Create Loyalty Tier</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            required
            placeholder="Code (e.g. GOLD)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Tier Name (e.g. Gold VIP)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            placeholder="Min Lifetime Spend (IDR)"
            value={minSpend}
            onChange={(e) => setMinSpend(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            placeholder="Min Points"
            value={minPoints}
            onChange={(e) => setMinPoints(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="0.1"
            min={0}
            placeholder="Earn Rate / 10k IDR"
            value={earnRate}
            onChange={(e) => setEarnRate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            placeholder="Point Value (IDR)"
            value={pointValue}
            onChange={(e) => setPointValue(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            placeholder="Member Discount (%)"
            value={discountPct}
            onChange={(e) => setDiscountPct(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Add Tier"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3 text-right">Min Spend</th>
              <th className="px-4 py-3 text-right">Earn / 10k</th>
              <th className="px-4 py-3 text-right">Point Value</th>
              <th className="px-4 py-3 text-right">Discount %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tiers.map((tier) => (
              <tr key={tier.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{tier.code}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{tier.name}</td>
                <td className="px-4 py-3 text-right tabular-nums">Rp {tier.min_lifetime_spend.toLocaleString("id-ID")}</td>
                <td className="px-4 py-3 text-right tabular-nums">{tier.earn_rate_per_10k} pts</td>
                <td className="px-4 py-3 text-right tabular-nums">Rp {tier.point_value_idr.toLocaleString("id-ID")}</td>
                <td className="px-4 py-3 text-right tabular-nums">{tier.discount_pct}%</td>
              </tr>
            ))}
            {tiers.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No loyalty tiers configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
