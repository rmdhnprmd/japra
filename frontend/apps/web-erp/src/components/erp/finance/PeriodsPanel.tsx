"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface PeriodsPanelProps {
  periods: AccountingPeriodDto[];
  canLock: boolean;
  canEnsure?: boolean;
  submitting: boolean;
  onEnsurePeriod: (yearMonth: string) => Promise<void>;
  onLockPeriod: (periodId: string) => Promise<void>;
  onRequestLock: (periodId: string) => Promise<void>;
  onRequestReopen: (periodId: string, reason: string) => Promise<void>;
}

export function PeriodsPanel({
  periods,
  canLock,
  canEnsure = true,
  submitting,
  onEnsurePeriod,
  onLockPeriod,
  onRequestLock,
  onRequestReopen,
}: PeriodsPanelProps) {
  const [newYm, setNewYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState("");

  async function handleEnsure(e: FormEvent) {
    e.preventDefault();
    await onEnsurePeriod(newYm);
  }

  return (
    <div className="space-y-4">
      {canEnsure ? (
        <form onSubmit={handleEnsure} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-4">
          <span className="text-xs font-semibold text-ink">Accounting Period (YYYY-MM):</span>
          <input required pattern="\d{4}-\d{2}" value={newYm} onChange={(e) => setNewYm(e.target.value)} className="w-32 rounded-lg border border-line-strong bg-bg px-3 py-1.5 font-mono text-xs text-ink" />
          <button type="submit" disabled={submitting} className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink">
            Open / Ensure Period
          </button>
        </form>
      ) : null}

      <div className="space-y-2.5">
        {periods.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            No accounting periods recorded in this scope. Use the &ldquo;Open / Ensure Period&rdquo; form above to open one.
          </div>
        ) : null}
        {periods.map((p) => (
          <div key={p.id} className="rounded-2xl border border-line bg-surface p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-semibold text-accent">
                  {p.period_year_month} · {p.branch_name ?? "Branch"}
                </p>
                <p className="text-[11px] text-muted">
                  Reopen count: {p.reopen_count} {p.reopen_count >= 2 ? "(Next reopen requires Platform Compliance SLA)" : ""}
                  {p.reopen_window_ends_at && p.status === "REOPENED_48H" ? ` · 48h Window ends ${formatDateTimeId(p.reopen_window_ends_at)}` : ""}
                  {p.compliance_clearance_status ? ` · Compliance: ${p.compliance_clearance_status}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{p.status}</span>
                {canLock && ["OPEN", "REOPENED_48H"].includes(p.status) ? (
                  <>
                    <button type="button" disabled={submitting} onClick={() => onLockPeriod(p.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink">
                      Lock Period (0-Override)
                    </button>
                    <button type="button" disabled={submitting} onClick={() => onRequestLock(p.id)} className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink">
                      Request TA Lock (0-Acc)
                    </button>
                  </>
                ) : null}
                {p.status === "LOCKED" ? (
                  <button type="button" onClick={() => setReopeningId(reopeningId === p.id ? null : p.id)} className="rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink">
                    Request 48h Reopen
                  </button>
                ) : null}
              </div>
            </div>
            {reopeningId === p.id ? (
              <div className="mt-2.5 flex flex-wrap gap-2 rounded-xl border border-line bg-bg/60 p-2.5">
                <input value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Audit justification for reopening locked period..." className="flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                <button
                  type="button"
                  disabled={submitting || reopenReason.trim().length < 5}
                  onClick={async () => {
                    await onRequestReopen(p.id, reopenReason.trim());
                    setReopeningId(null);
                    setReopenReason("");
                  }}
                  className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-50"
                >
                  {p.reopen_count >= 2 ? "Escalate to Platform Compliance" : "Submit to TA PIN Approval"}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

