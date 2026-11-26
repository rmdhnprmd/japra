"use client";

import { ShieldAlert } from "lucide-react";
import { AuditorDecisionForm } from "./AuditorDecisionForm";
import { AuditorSummaryGrid } from "./AuditorSummaryGrid";
import { useAuditorOversight } from "./useAuditorOversight";

interface AuditorOversightCardProps {
  token: string;
}

export function AuditorOversightCard({ token }: AuditorOversightCardProps) {
  const {
    summary,
    loading,
    error,
    notice,
    reason,
    setReason,
    turnstileToken,
    setTurnstileToken,
    submitting,
    handleDecision,
  } = useAuditorOversight(token);

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-line pb-4">
        <ShieldAlert className="size-5 text-accent" aria-hidden />
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
            JapraERP · External Auditor Oversight (One-Time 256-bit Link)
          </p>
          <h1 className="font-display text-lg font-semibold text-ink">
            Otorisasi Sub-Batch Owner Payroll
          </h1>
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-xs text-muted">Memuat ringkasan otorisasi...</p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="mt-4 rounded-xl border border-positive/40 bg-positive/10 p-3 text-xs text-ink">
          {notice}
        </div>
      ) : null}

      {summary ? (
        <div className="mt-4 space-y-4 text-xs">
          <AuditorSummaryGrid summary={summary} />
          <AuditorDecisionForm
            summary={summary}
            reason={reason}
            onReasonChange={setReason}
            turnstileToken={turnstileToken}
            onTurnstileTokenChange={setTurnstileToken}
            submitting={submitting}
            onDecision={handleDecision}
          />
        </div>
      ) : null}
    </div>
  );
}
