"use client";

import type {
  PlatformAuditLogDto,
  PlatformHolidayDto,
  PlatformQueueOpsOverviewDto,
  PlatformServerHealthDto,
  PlatformUserDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  createPlatformHoliday,
  deletePlatformHoliday,
  fetchPlatformAdmins,
  fetchPlatformAuditLogs,
  fetchPlatformHealth,
  fetchPlatformHolidays,
  fetchPlatformQueueOps,
} from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";
import { QueueOpsPanel } from "./QueueOpsPanel";

type SystemTab = "health" | "queue" | "audit" | "holidays" | "admins";

export function SystemConsoleView() {
  const [tab, setTab] = useState<SystemTab>("health");
  const [health, setHealth] = useState<PlatformServerHealthDto | null>(null);
  const [queueOverview, setQueueOverview] = useState<PlatformQueueOpsOverviewDto | null>(null);
  const [webhookFilter, setWebhookFilter] = useState("FAILED_ONLY");
  const [logs, setLogs] = useState<PlatformAuditLogDto[]>([]);
  const [holidays, setHolidays] = useState<PlatformHolidayDto[]>([]);
  const [admins, setAdmins] = useState<PlatformUserDto[]>([]);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    if (tab === "health") {
      const res = await fetchPlatformHealth();
      if (res.ok && res.data) setHealth(res.data);
      else setError(extractApiErrorMessage(res.data, "Failed to load server health."));
    } else if (tab === "queue") {
      const res = await fetchPlatformQueueOps(webhookFilter);
      if (res.ok && res.data) setQueueOverview(res.data);
      else setError(extractApiErrorMessage(res.data, "Failed to load queue operations overview."));
    } else if (tab === "audit") {
      const res = await fetchPlatformAuditLogs();
      if (res.ok && res.data) setLogs(res.data.audit_logs);
      else setError(extractApiErrorMessage(res.data, "Failed to load audit trail."));
    } else if (tab === "holidays") {
      const res = await fetchPlatformHolidays();
      if (res.ok && res.data) setHolidays(res.data.holidays);
      else setError(extractApiErrorMessage(res.data, "Failed to load system holidays."));
    } else {
      const res = await fetchPlatformAdmins();
      if (res.ok && res.data) setAdmins(res.data.platform_admins);
      else setError(extractApiErrorMessage(res.data, "Failed to load platform admins."));
    }
  }, [tab, webhookFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    const res = await createPlatformHoliday({ holiday_date: holidayDate, name: holidayName });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to add holiday."));
    else {
      setHolidayDate("");
      setHolidayName("");
      void loadData();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Platform System & Observability</h1>
          <p className="text-xs text-muted">Live service health, immutable platform audit trail, national holidays, and internal operators.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["health", "queue", "audit", "holidays", "admins"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                tab === t ? "bg-ink text-canvas" : "border border-line bg-surface"
              }`}
            >
              {t === "queue" ? "Queue & Replay" : t}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      {tab === "health" && health ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {health.components.map((c) => (
            <div key={c.name} className="rounded-xl border border-line bg-surface p-4">
              <p className="text-xs font-semibold">{c.name}</p>
              <p className="mt-1 font-mono text-xs text-emerald-700">{c.status}</p>
              <p className="mt-0.5 text-[11px] text-muted">{c.detail}</p>
            </div>
          ))}
        </div>
      ) : null}

      {tab === "queue" ? (
        <QueueOpsPanel
          overview={queueOverview}
          webhookFilter={webhookFilter}
          onWebhookFilterChange={setWebhookFilter}
          onRefresh={loadData}
        />
      ) : null}

      {tab === "audit" ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-mono text-[11px]">{l.created_at}</td>
                  <td className="px-3 py-2 font-mono">{l.action}</td>
                  <td className="px-3 py-2">{l.actor_email ?? l.actor_name}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{l.target_type ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "holidays" ? (
        <div className="space-y-3">
          <form onSubmit={handleAddHoliday} className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
            <input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} required className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
            <input value={holidayName} onChange={(e) => setHolidayName(e.target.value)} required placeholder="Holiday name" className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
            <button type="submit" className="rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas">Add Holiday</button>
          </form>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-line">
                {holidays.map((h) => (
                  <tr key={h.id}>
                    <td className="px-3 py-2 font-mono">{h.holiday_date}</td>
                    <td className="px-3 py-2">{h.name}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => void deletePlatformHoliday(h.id).then(() => loadData())} className="text-[11px] text-red-700 underline">
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "admins" ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Operator</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">MFA</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">{a.full_name} ({a.email})</td>
                  <td className="px-3 py-2 font-mono">{a.platform_role}</td>
                  <td className="px-3 py-2 font-mono">{a.is_mfa_enabled ? "ENFORCED" : "OFF"}</td>
                  <td className="px-3 py-2 font-mono">{a.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
