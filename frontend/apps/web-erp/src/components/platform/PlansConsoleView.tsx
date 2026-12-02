"use client";

import type { PlatformPlanDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { createPlatformPlan, fetchPlatformPlans, updatePlatformPlan } from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function PlansConsoleView() {
  const [plans, setPlans] = useState<PlatformPlanDto[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("299000");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    const res = await fetchPlatformPlans();
    if (res.ok && res.data) setPlans(res.data.plans);
    else setError(extractApiErrorMessage(res.data, "Failed to load plans."));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPlans();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPlans]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await createPlatformPlan({
      code,
      name,
      monthly_price_per_branch: Number(price),
      is_active: true,
    });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to create plan."));
    else {
      setCode("");
      setName("");
      setMessage("Plan created.");
      void loadPlans();
    }
  }

  async function toggleActive(plan: PlatformPlanDto) {
    const res = await updatePlatformPlan(plan.id, { is_active: !plan.is_active });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to update plan."));
    else void loadPlans();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Plans & Pricing</h1>
        <p className="text-xs text-muted">Manage 5 canonical subscription tiers and per-branch pricing.</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{message}</p> : null}

      <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Plan Code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="ENTERPRISE_PLUS" className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Display Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enterprise Plus" className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Price / Branch (IDR)</span>
          <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <button type="submit" className="rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas">
          Add Plan
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line text-[11px] text-muted">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Monthly / Branch</th>
              <th className="px-3 py-2">Max Branches</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {plans.map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-2 font-mono font-semibold">{p.code}</td>
                <td className="px-3 py-2">{p.name}</td>
                <td className="px-3 py-2 font-mono">Rp {p.monthly_price_per_branch.toLocaleString("id-ID")}</td>
                <td className="px-3 py-2 font-mono">{p.max_branches ?? "Unlimited"}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void toggleActive(p)}
                    className="rounded border border-line px-2 py-0.5 font-mono text-[11px]"
                  >
                    {p.is_active ? "ACTIVE" : "INACTIVE"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
