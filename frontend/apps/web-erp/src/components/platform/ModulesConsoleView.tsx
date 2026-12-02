"use client";

import type { PlatformModuleDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { createPlatformModule, fetchPlatformModules } from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function ModulesConsoleView() {
  const [modules, setModules] = useState<PlatformModuleDto[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("150000");
  const [error, setError] = useState<string | null>(null);

  const loadModules = useCallback(async () => {
    const res = await fetchPlatformModules();
    if (res.ok && res.data) setModules(res.data.modules);
    else setError(extractApiErrorMessage(res.data, "Failed to load module catalog."));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadModules();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadModules]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await createPlatformModule({
      code,
      name,
      category: "CORE_ADDON",
      monthly_price: Number(price),
    });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to create module."));
    else {
      setCode("");
      setName("");
      void loadModules();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Module Catalog</h1>
        <p className="text-xs text-muted">Configure core add-on modules (Sales Channels, Projects, Manufacturing, CRM, Warehouse) and eligibility.</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Module Code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="SALES_CHANNELS" className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Module Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Omnichannel Sales Channels" className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Monthly Price (IDR)</span>
          <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <button type="submit" className="rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas">
          Add Module
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line text-[11px] text-muted">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Monthly Price</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {modules.map((m) => (
              <tr key={m.id}>
                <td className="px-3 py-2 font-mono font-semibold">{m.code}</td>
                <td className="px-3 py-2">{m.name}</td>
                <td className="px-3 py-2 font-mono">{m.category}</td>
                <td className="px-3 py-2 font-mono">Rp {m.monthly_price.toLocaleString("id-ID")}</td>
                <td className="px-3 py-2 font-mono">{m.is_active ? "ACTIVE" : "INACTIVE"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
