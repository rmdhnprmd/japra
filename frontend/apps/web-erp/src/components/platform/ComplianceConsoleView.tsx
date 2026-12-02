"use client";

import type { PlatformPeriodReopenItemDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { decidePlatformPeriodReopen, fetchPlatformPeriodReopens } from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function ComplianceConsoleView() {
  const [items, setItems] = useState<PlatformPeriodReopenItemDto[]>([]);
  const [notes, setNotes] = useState("Reviewed accounting trail and supporting evidence.");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    const res = await fetchPlatformPeriodReopens();
    if (res.ok && res.data) setItems(res.data.period_reopens);
    else setError(extractApiErrorMessage(res.data, "Failed to load compliance queue."));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadItems();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadItems]);

  async function decide(periodId: string, decision: "APPROVE" | "REJECT") {
    setError(null);
    const res = await decidePlatformPeriodReopen(periodId, { decision, notes });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Unable to record compliance decision."));
    else {
      setMessage(`Period reopen ${decision === "APPROVE" ? "approved" : "permanently vetoed"}.`);
      void loadItems();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Compliance & Period Reopen Audits</h1>
        <p className="text-xs text-muted">3rd+ Accounting Period Reopen Clearance (SLA 2 business days) with absolute veto authority.</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{message}</p> : null}

      <label className="block space-y-1 text-xs">
        <span className="text-muted">Compliance Decision Notes (required)</span>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full max-w-xl rounded-lg border border-line bg-surface px-3 py-1.5 text-xs"
        />
      </label>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line text-[11px] text-muted">
            <tr>
              <th className="px-3 py-2">Tenant / Branch</th>
              <th className="px-3 py-2">Period</th>
              <th className="px-3 py-2">Reopen Count</th>
              <th className="px-3 py-2">Clearance Status</th>
              <th className="px-3 py-2">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-3 py-2">
                  <p className="font-medium">{item.tenant_legal_name}</p>
                  <p className="text-[11px] text-muted">{item.branch_name}</p>
                </td>
                <td className="px-3 py-2 font-mono">{item.period_year_month}</td>
                <td className="px-3 py-2 font-mono">{item.reopen_count}</td>
                <td className="px-3 py-2 font-mono">{item.compliance_clearance_status ?? "PENDING"}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decide(item.id, "APPROVE")}
                      className="rounded bg-ink px-2.5 py-1 text-[11px] text-canvas"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(item.id, "REJECT")}
                      className="rounded border border-red-400 px-2.5 py-1 text-[11px] text-red-700"
                    >
                      Veto Reject
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
