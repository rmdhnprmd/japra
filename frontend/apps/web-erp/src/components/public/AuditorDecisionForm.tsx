"use client";

import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { CheckCircle2, Clock, FileCheck2, XCircle } from "lucide-react";
import { TurnstileWidget } from "@/components/auth/signup/TurnstileWidget";
import type { AuditorDecision } from "./useAuditorOversight";

interface AuditorDecisionFormProps {
  summary: AuditorOversightSummaryDto;
  reason: string;
  onReasonChange: (value: string) => void;
  turnstileToken: string | null;
  onTurnstileTokenChange: (token: string | null) => void;
  submitting: boolean;
  onDecision: (decision: AuditorDecision) => void;
}

function formatInactiveNotice(summary: AuditorOversightSummaryDto): {
  icon: typeof Clock;
  text: string;
} {
  if (summary.is_consumed) {
    return {
      icon: FileCheck2,
      text: `This single-use link has already been processed (${summary.status}).`,
    };
  }
  if (summary.is_expired) {
    return {
      icon: Clock,
      text: `This single-use link has expired (${summary.status}).`,
    };
  }
  return {
    icon: Clock,
    text: `This single-use link has been processed (${summary.status}) or expired.`,
  };
}

/**
 * Renders the external auditor sign-off/rejection controls or read-only processed state.
 */
export function AuditorDecisionForm({
  summary,
  reason,
  onReasonChange,
  turnstileToken,
  onTurnstileTokenChange,
  submitting,
  onDecision,
}: AuditorDecisionFormProps) {
  if (!summary.can_decide) {
    const inactive = formatInactiveNotice(summary);
    const Icon = inactive.icon;

    return (
      <div className="flex items-start gap-3 rounded-xl border border-line/60 bg-surface-2/60 p-4 text-muted">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface">
          <Icon className="size-4 text-muted/80" aria-hidden />
        </div>
        <div className="space-y-1 pt-0.5">
          <p className="leading-snug">{inactive.text}</p>
          {summary.auditor_decision_reason ? (
            <p className="text-[11px] text-ink">
              Auditor notes:{" "}
              <span className="font-medium">{summary.auditor_decision_reason}</span>
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="h-px bg-gradient-to-r from-transparent via-line to-transparent" />

      <div>
        <label
          htmlFor="auditor-decision-reason"
          className="mb-1.5 block text-xs font-medium text-ink"
        >
          Decision Notes / Reason{" "}
          <span className="font-normal text-muted">(required when rejecting)</span>
        </label>
        <textarea
          id="auditor-decision-reason"
          rows={3}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Enter auditor review notes..."
          className="w-full rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-xs text-ink placeholder:text-muted/50 focus:border-accent/40 focus:ring-1 focus:ring-accent/20 focus:outline-none"
        />
      </div>

      <TurnstileWidget disabled={submitting} onTokenChange={onTurnstileTokenChange} />

      <div className="flex flex-wrap gap-2.5 pt-0.5">
        <button
          type="button"
          disabled={submitting || !turnstileToken}
          onClick={() => onDecision("APPROVE")}
          className="inline-flex items-center gap-2 rounded-xl bg-positive px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-50"
        >
          <CheckCircle2 className="size-4" aria-hidden />
          <span>{submitting ? "Processing…" : "Approve & Sign"}</span>
        </button>
        <button
          type="button"
          disabled={submitting || !turnstileToken}
          onClick={() => onDecision("REJECT")}
          className="inline-flex items-center gap-2 rounded-xl border border-danger/40 bg-danger/[0.06] px-5 py-2.5 text-xs font-semibold text-danger transition-all hover:border-danger/60 hover:bg-danger/[0.1] disabled:opacity-50"
        >
          <XCircle className="size-4" aria-hidden />
          <span>Reject Sub-Batch</span>
        </button>
      </div>
    </div>
  );
}
