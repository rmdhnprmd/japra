"use client";

import type { PlatformSupportHandoffDto, PlatformSupportSessionDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  createPlatformSupportSession,
  fetchPlatformSupportSessions,
  issuePlatformSupportHandoff,
  revokePlatformSupportSession,
} from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function SupportConsoleView() {
  const [sessions, setSessions] = useState<PlatformSupportSessionDto[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [reason, setReason] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [issuedHandoff, setIssuedHandoff] = useState<PlatformSupportHandoffDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    const res = await fetchPlatformSupportSessions();
    if (res.ok && res.data) setSessions(res.data.support_sessions);
    else setError(extractApiErrorMessage(res.data, "Failed to load support sessions."));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSessions();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSessions]);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIssuedHandoff(null);
    const res = await createPlatformSupportSession({
      tenant_id: tenantId,
      reason,
      requested_duration_minutes: durationMinutes,
    });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to request support session."));
    else {
      setTenantId("");
      setReason("");
      setMessage("Read-only support session requested. Awaiting Tenant Admin approval.");
      void loadSessions();
    }
  }

  async function handleHandoff(sessionId: string) {
    setError(null);
    const res = await issuePlatformSupportHandoff(sessionId);
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to issue handoff."));
    else {
      setIssuedHandoff(res.data.handoff);
      setMessage("60-second single-use Read-Only handoff ticket issued.");
      void loadSessions();
    }
  }

  async function handleRevoke(sessionId: string) {
    setError(null);
    const res = await revokePlatformSupportSession(sessionId);
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to revoke session."));
    else {
      setIssuedHandoff(null);
      setMessage("Support session revoked.");
      void loadSessions();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Support & Read-Only Impersonate</h1>
        <p className="text-xs text-muted">Max 60-minute sessions strictly locked to SET LOCAL TRANSACTION READ ONLY after Tenant Admin approval.</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{message}</p> : null}

      {issuedHandoff ? (
        <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-xs text-emerald-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              One-Time Read-Only Handoff Link Ready (expires in 60s · Session until{" "}
              {new Date(issuedHandoff.session_expires_at).toLocaleTimeString()})
            </p>
            <span className="rounded bg-emerald-900 px-2 py-0.5 font-mono text-[10px] text-white">
              {issuedHandoff.read_only_mode}
            </span>
          </div>
          <p className="break-all rounded border border-emerald-200 bg-white px-2.5 py-1.5 font-mono text-[11px]">
            {issuedHandoff.handoff_url}
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={issuedHandoff.handoff_url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-ink px-3 py-1.5 font-medium text-canvas"
            >
              Open Read-Only Session
            </a>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(issuedHandoff.handoff_url)}
              className="rounded-lg border border-line bg-white px-3 py-1.5 font-medium"
            >
              Copy URL
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleRequest} className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Target Tenant UUID</span>
          <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} required placeholder="019..." className="w-72 rounded-lg border border-line bg-canvas px-2.5 py-1.5 font-mono text-xs" />
        </label>
        <label className="min-w-64 flex-1 space-y-1 text-xs">
          <span className="block text-muted">Investigation Reason</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} required minLength={10} placeholder="Investigate POS offline sync anomaly..." className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block text-muted">Duration</span>
          <select value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs">
            <option value={15}>15 min</option>
            <option value={30}>30 min</option>
            <option value={60}>60 min</option>
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas">
          Request Read-Only Access
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line text-[11px] text-muted">
            <tr>
              <th className="px-3 py-2">Tenant</th>
              <th className="px-3 py-2">Operator</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sessions.map((s) => (
              <tr key={s.id}>
                <td className="px-3 py-2 font-medium">{s.tenant_legal_name}</td>
                <td className="px-3 py-2">{s.operator_email}</td>
                <td className="px-3 py-2">{s.reason}</td>
                <td className="px-3 py-2 font-mono">{s.status}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    {s.status === "APPROVED" ? (
                      <button type="button" onClick={() => void handleHandoff(s.id)} className="rounded bg-ink px-2.5 py-1 text-[11px] text-canvas">
                        Issue Handoff
                      </button>
                    ) : null}
                    {s.status !== "REVOKED" && s.status !== "EXPIRED" && s.status !== "REJECTED" ? (
                      <button type="button" onClick={() => void handleRevoke(s.id)} className="rounded border border-line px-2.5 py-1 text-[11px]">
                        Revoke
                      </button>
                    ) : null}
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
