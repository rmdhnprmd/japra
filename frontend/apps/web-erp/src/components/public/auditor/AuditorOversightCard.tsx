"use client";

import { ShieldCheck } from "lucide-react";
import {
  OversightCardHeader,
  OversightCardShell,
} from "@/components/shared/OversightCardPrimitives";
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
    <OversightCardShell tone="lavender" frosted className="max-w-[40rem]">
      <div className="p-6 sm:p-8">
        <OversightCardHeader
          icon={ShieldCheck}
          badgeLabel="External Auditor Oversight"
          title="Owner Payroll Sub-Batch Authorization"
          tone="lavender"
        />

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
    </OversightCardShell>
  );
}
