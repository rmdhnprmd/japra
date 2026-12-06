"use client";

import { useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

interface JournalReversePanelProps {
  journalId: string;
  journalNumber: string;
  submitting: boolean;
  errorMessage?: string | null;
  onCancel?: () => void;
  onConfirm: (reason: string, postingDate?: string) => Promise<void>;
}

/**
 * Reusable append-only General Ledger journal reversal form.
 * Shared across the Journal detail page and the list quick-action modal.
 */
export function JournalReversePanel({
  journalId,
  journalNumber,
  submitting,
  errorMessage = null,
  onCancel,
  onConfirm,
}: JournalReversePanelProps) {
  const [reason, setReason] = useState("");
  const [postingDate, setPostingDate] = useState("");
  const trimmed = reason.trim();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (trimmed.length < 5) return;
    await onConfirm(trimmed, postingDate || undefined);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p className="text-xs leading-relaxed text-muted">
        General Ledger entries are append-only and never mutated. Posting creates a balanced contra
        journal entry reversing <span className="font-mono font-semibold text-ink">{journalNumber}</span>.
      </p>

      {errorMessage ? (
        <ErpCallout tone="danger" size="sm">
          {errorMessage}
        </ErpCallout>
      ) : null}

      <ErpFormField
        htmlFor={`journal-reverse-reason-${journalId}`}
        label="Audit Reason for Reversal (min 5 chars)"
      >
        <ErpInput
          id={`journal-reverse-reason-${journalId}`}
          name="reverse_reason"
          required
          minLength={5}
          maxLength={500}
          noMargin
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why a contra reversal entry is needed..."
          disabled={submitting}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`journal-reverse-date-${journalId}`}
        label="Reversal Posting Date (optional, defaults to original / today)"
      >
        <ErpInput
          id={`journal-reverse-date-${journalId}`}
          name="posting_date"
          type="date"
          noMargin
          mono
          value={postingDate}
          onChange={(e) => setPostingDate(e.target.value)}
          disabled={submitting}
        />
      </ErpFormField>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <ErpButton type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>
            Cancel
          </ErpButton>
        ) : null}
        <ErpButton
          type="submit"
          variant="cta"
          size="sm"
          disabled={submitting || trimmed.length < 5}
          className="gap-1.5"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>{submitting ? "Posting Reversal..." : "Post Append-Only Reversal"}</span>
        </ErpButton>
      </div>
    </form>
  );
}
