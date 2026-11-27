"use client";

import { ShieldCheck } from "lucide-react";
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
    <div className="relative mx-auto w-full max-w-[40rem] overflow-hidden rounded-2xl border border-line/60 bg-surface shadow-lg shadow-black/20 ring-1 ring-accent/[0.08]">
      {/* Top accent bar */}
      <div className="h-1 w-full bg-gradient-to-r from-accent/60 via-accent to-accent/60" />

      <div className="p-6 sm:p-8">
        {/* Header */}
        <div className="flex items-start gap-3 pb-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 ring-1 ring-accent/20">
            <ShieldCheck className="size-5 text-accent" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
              External Auditor Oversight
            </p>
            <h1 className="font-display text-lg font-semibold leading-snug text-ink sm:text-xl">
              Owner Payroll Sub-Batch Authorization
            </h1>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-transparent via-line to-transparent" />

        {/* Loading skeleton */}
        {loading ? (
          <div className="space-y-3 py-10">
            <div className="mx-auto h-2 w-40 animate-pulse rounded-full bg-surface-2" />
            <div className="mx-auto h-2 w-28 animate-pulse rounded-full bg-surface-2" />
            <p className="pt-2 text-center text-xs text-muted">Loading authorization summary…</p>
          </div>
        ) : null}

        {/* Error */}
        {error ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/[0.06] p-3.5 text-xs"
          >
            <div className="mt-0.5 size-1.5 shrink-0 rounded-full bg-danger" />
            <p className="text-danger-ink">{error}</p>
          </div>
        ) : null}

        {/* Success notice */}
        {notice ? (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-positive/30 bg-positive/[0.06] p-3.5 text-xs">
            <div className="mt-0.5 size-1.5 shrink-0 rounded-full bg-positive" />
            <p className="text-ink">{notice}</p>
          </div>
        ) : null}

        {/* Summary + Decision */}
        {summary ? (
          <div className="mt-5 space-y-5 text-xs">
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
    </div>
  );
}
