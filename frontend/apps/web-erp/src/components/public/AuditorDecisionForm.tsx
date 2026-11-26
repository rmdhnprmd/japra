"use client";

import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { CheckCircle2, XCircle } from "lucide-react";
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

function formatInactiveNotice(summary: AuditorOversightSummaryDto): string {
  if (summary.is_consumed) {
    return `Tautan sekali pakai ini sudah diproses (${summary.status}).`;
  }
  if (summary.is_expired) {
    return `Tautan sekali pakai ini telah kedaluwarsa (${summary.status}).`;
  }
  return `Tautan sekali pakai ini sudah diproses (${summary.status}) atau kedaluwarsa.`;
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
    return (
      <div className="space-y-1 rounded-xl border border-line bg-surface-2 p-3 text-muted">
        <p>{formatInactiveNotice(summary)}</p>
        {summary.auditor_decision_reason ? (
          <p className="text-[11px] text-ink">
            Catatan auditor: <span className="font-medium">{summary.auditor_decision_reason}</span>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div>
        <label htmlFor="auditor-decision-reason" className="block font-medium text-ink">
          Catatan / Alasan Keputusan (wajib jika menolak)
        </label>
        <textarea
          id="auditor-decision-reason"
          rows={2}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Tuliskan catatan pemeriksaan auditor..."
          className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
        />
      </div>

      <TurnstileWidget disabled={submitting} onTokenChange={onTurnstileTokenChange} />

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={submitting || !turnstileToken}
          onClick={() => onDecision("APPROVE")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-positive px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          <CheckCircle2 className="size-4" aria-hidden />
          <span>{submitting ? "Memproses..." : "Setujui & Tandatangani"}</span>
        </button>
        <button
          type="button"
          disabled={submitting || !turnstileToken}
          onClick={() => onDecision("REJECT")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-50"
        >
          <XCircle className="size-4" aria-hidden />
          <span>Tolak Sub-Batch</span>
        </button>
      </div>
    </div>
  );
}
