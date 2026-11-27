"use client";

import type { PosAnomalyAuditDto, PosAnomalyResolution } from "@japra/api-contract";
import { useState } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PosAnomalyAuditsPanelProps {
  anomalies: PosAnomalyAuditDto[];
  canResolve: boolean;
  submitting: boolean;
  onResolveAnomaly: (
    auditId: string,
    payload: { resolution: PosAnomalyResolution; notes?: string },
  ) => Promise<void>;
}

const RESOLUTION_OPTIONS: Array<{ value: PosAnomalyResolution; label: string }> = [
  { value: "AUDITED_ACCEPTED", label: "Accept as Promo / Price Expense" },
  { value: "CHARGED_TO_STAFF_RECEIVABLE", label: "Deduct Salary / Cashier Receivable (PP 36/2021)" },
  { value: "RESOLVED_REFUNDED", label: "Refund Overpayment / Duplicate QRIS" },
  { value: "RESOLVED_CASH_REVERSED", label: "Void / Correct Cash Entry" },
];

export function PosAnomalyAuditsPanel({
  anomalies,
  canResolve,
  submitting,
  onResolveAnomaly,
}: PosAnomalyAuditsPanelProps) {
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  if (anomalies.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No offline anomalies, duplicate QRIS conflicts, revoked PIN events, or manual clock drifts found.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {anomalies.map((audit) => (
        <div key={audit.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger-ink">
                  {audit.rule_code}
                </span>
                <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                  Variance / Amount: {formatIdr(audit.discrepancy_amount)}
                </span>
                <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                  {audit.status}
                </span>
              </div>
              <p className="font-mono text-[11px] text-muted">
                Receipt: {audit.order?.receipt_number ?? "—"} · Cashier: {audit.cashier?.full_name ?? "—"} ·{" "}
                {audit.branch?.name ?? audit.branch_id} · {formatDateTimeId(audit.created_at)}
              </p>
              {audit.resolution_notes ? (
                <p className="text-xs text-ink">Notes: {audit.resolution_notes}</p>
              ) : null}
            </div>

            {canResolve && audit.status === "PENDING_AUDIT" ? (
              <div className="w-full space-y-2 pt-2 md:w-auto md:min-w-80">
                <input
                  placeholder="Auditor or manager investigation notes..."
                  value={notesById[audit.id] ?? ""}
                  onChange={(e) => setNotesById((prev) => ({ ...prev, [audit.id]: e.target.value }))}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs text-ink"
                />
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {RESOLUTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void onResolveAnomaly(audit.id, {
                          resolution: opt.value,
                          notes: notesById[audit.id]?.trim() || undefined,
                        })
                      }
                      className="rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-left text-[11px] font-medium text-ink transition hover:border-accent disabled:opacity-50"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
