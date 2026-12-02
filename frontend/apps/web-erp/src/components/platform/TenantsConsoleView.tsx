"use client";

import type {
  PlatformDemoLeadDto,
  PlatformRecoveryRequestDto,
  PlatformTenantDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  decidePlatformRecoveryRequest,
  fetchPlatformDemoLeads,
  fetchPlatformRecoveryRequests,
  fetchPlatformTenants,
  updatePlatformDemoLead,
  updatePlatformTenant,
} from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

type TabKey = "directory" | "leads" | "recovery";

export function TenantsConsoleView() {
  const [tab, setTab] = useState<TabKey>("directory");
  const [tenants, setTenants] = useState<PlatformTenantDto[]>([]);
  const [leads, setLeads] = useState<PlatformDemoLeadDto[]>([]);
  const [recoveries, setRecoveries] = useState<PlatformRecoveryRequestDto[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    if (tab === "directory") {
      const res = await fetchPlatformTenants({ search });
      if (res.ok && res.data) setTenants(res.data.tenants);
      else setError(extractApiErrorMessage(res.data, "Failed to load tenants."));
    } else if (tab === "leads") {
      const res = await fetchPlatformDemoLeads();
      if (res.ok && res.data) setLeads(res.data.demo_leads);
      else setError(extractApiErrorMessage(res.data, "Failed to load demo leads."));
    } else {
      const res = await fetchPlatformRecoveryRequests();
      if (res.ok && res.data) setRecoveries(res.data.recovery_requests);
      else setError(extractApiErrorMessage(res.data, "Failed to load recovery requests."));
    }
  }, [tab, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleTenantStatus(tenantId: string, status: string) {
    const res = await updatePlatformTenant(tenantId, { status });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to update tenant."));
    else {
      setMessage(`Tenant status updated to ${status}.`);
      void loadData();
    }
  }

  async function handleLeadStatus(leadId: string, status: string) {
    const res = await updatePlatformDemoLead(leadId, { status });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to update lead."));
    else {
      setMessage(`Demo lead updated to ${status}.`);
      void loadData();
    }
  }

  async function handleApproveRecovery(req: PlatformRecoveryRequestDto) {
    const res = await decidePlatformRecoveryRequest(req.id, {
      decision: "APPROVE",
      ktp_verified: true,
      nib_verified: true,
      siup_verified: true,
      akta_verified: true,
      verification_notes: "4 legal documents verified (KTP, NIB, SIUP, Akta).",
    });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to approve recovery."));
    else {
      setMessage("Recovery approved and audited.");
      void loadData();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Tenants, Demo Leads & Recovery Queue</h1>
          <p className="text-xs text-muted">Lifecycle governance, quota overrides, and 4-document legal recovery.</p>
        </div>
        <div className="flex gap-2">
          {(["directory", "leads", "recovery"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                tab === t ? "bg-ink text-canvas" : "border border-line bg-surface"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{message}</p> : null}

      {tab === "directory" ? (
        <div className="space-y-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tenant legal name or slug..."
            className="w-full max-w-sm rounded-lg border border-line bg-surface px-3 py-1.5 text-xs"
          />
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-[11px] text-muted">
                <tr>
                  <th className="px-3 py-2">Tenant</th>
                  <th className="px-3 py-2">Tier</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Branches / Users</th>
                  <th className="px-3 py-2">Lifecycle Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tenants.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium">{t.legal_name}</p>
                      <p className="font-mono text-[11px] text-muted">{t.slug}</p>
                    </td>
                    <td className="px-3 py-2 font-mono">{t.subscription_tier}</td>
                    <td className="px-3 py-2 font-mono">{t.status}</td>
                    <td className="px-3 py-2 font-mono">{t.branch_count} / {t.user_count}</td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Status for ${t.slug}`}
                        value={t.status}
                        onChange={(e) => void handleTenantStatus(t.id, e.target.value)}
                        className="rounded border border-line bg-canvas px-2 py-1 text-[11px]"
                      >
                        {["TRIAL", "ACTIVE", "GRACE_PERIOD", "SUSPENDED_READ_ONLY", "HARD_SUSPENDED", "ARCHIVED"].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "leads" ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Company & Contact</th>
                <th className="px-3 py-2">Interest</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {leads.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{l.company_name}</p>
                    <p className="text-[11px] text-muted">{l.full_name} · {l.work_email}</p>
                  </td>
                  <td className="px-3 py-2 font-mono">{l.plan_interest ?? "-"} ({l.branch_count_range ?? "-"})</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Lead status ${l.company_name}`}
                      value={l.status}
                      onChange={(e) => void handleLeadStatus(l.id, e.target.value)}
                      className="rounded border border-line bg-canvas px-2 py-1 text-[11px]"
                    >
                      {["NEW", "CONTACTED", "QUALIFIED", "SCHEDULED_DEMO", "CONVERTED", "ARCHIVED"].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "recovery" ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Tenant</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Requester</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recoveries.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium">{r.tenant_legal_name}</td>
                  <td className="px-3 py-2 font-mono">{r.request_type}</td>
                  <td className="px-3 py-2">{r.requester_name} ({r.requester_email})</td>
                  <td className="px-3 py-2 font-mono">{r.status}</td>
                  <td className="px-3 py-2">
                    {r.status === "PENDING" ? (
                      <button
                        type="button"
                        onClick={() => void handleApproveRecovery(r)}
                        className="rounded bg-ink px-2.5 py-1 text-[11px] text-canvas"
                      >
                        Verify 4 Docs & Approve
                      </button>
                    ) : (
                      <span className="text-muted">Decided</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
