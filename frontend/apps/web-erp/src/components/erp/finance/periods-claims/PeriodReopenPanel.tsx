"use client";

import { useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface PeriodReopenPanelProps {
  periodId: string;
  reopenCount: number;
  submitting: boolean;
  onRequestReopen: (reason: string) => Promise<void>;
}

/**
 * Reusable justification form to request a 48h locked-period reopen (TA PIN or Compliance SLA at 3+).
 */
export function PeriodReopenPanel({
  periodId,
  reopenCount,
  submitting,
  onRequestReopen,
}: PeriodReopenPanelProps) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (trimmed.length < 5) return;
    await onRequestReopen(trimmed);
    setReason("");
  }

  return (
    <ErpFormSectionCard
      icon={RotateCcw}
      title="Request 48-Hour Reopen"
      description={
        reopenCount >= 2
          ? "This period has reached 2+ reopens. Any further reopen requires Platform Compliance Officer SLA clearance before Tenant Admin confirmation."
          : "Reopening a locked period temporarily grants a 48-hour adjustment window after Tenant Admin Online PIN approval."
      }
      headerBorder={false}
    >
      <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <ErpFormField
            htmlFor={`period-reopen-reason-${periodId}`}
            label="Audit Justification (min 5 chars)"
          >
            <ErpInput
              id={`period-reopen-reason-${periodId}`}
              name="reopen_reason"
              required
              minLength={5}
              maxLength={500}
              noMargin
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Audit justification for reopening locked period..."
              disabled={submitting}
            />
          </ErpFormField>
        </div>
        <ErpButton
          type="submit"
          variant="cta"
          size="sm"
          disabled={submitting || trimmed.length < 5}
        >
          {reopenCount >= 2
            ? "Escalate to Platform Compliance"
            : "Submit to TA PIN Approval"}
        </ErpButton>
      </form>
    </ErpFormSectionCard>
  );
}
