"use client";

import { RotateCcw } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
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
  variant?: "modal" | "sheet";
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
  variant = "modal",
  onCancel,
  onConfirm,
}: JournalReversePanelProps) {
  const [reason, setReason] = useState("");
  const [postingDate, setPostingDate] = useState("");
  const trimmed = reason.trim();
  const isSheet = variant === "sheet";
  const inputClassName = isSheet ? ERP_SPLIT_INPUT_CLASS : undefined;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (trimmed.length < 5) return;
    await onConfirm(trimmed, postingDate || undefined);
  }

  return (
    <form onSubmit={handleSubmit} className={isSheet ? "space-y-4" : "space-y-3"}>
      <p className="text-xs leading-relaxed text-muted">
        General Ledger entries are append-only and never mutated. Posting creates a balanced contra
        journal entry reversing <span className="font-mono font-semibold text-ink">{journalNumber}</span>.
      </p>

      {errorMessage ? (
        <ErpCallout tone="danger" size="sm">
          {errorMessage}
        </ErpCallout>
      ) : null}

      <div
        className={
          isSheet
            ? "grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]"
            : "space-y-3"
        }
      >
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
            noMargin={!isSheet}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why a contra reversal entry is needed..."
            disabled={submitting}
            className={inputClassName}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`journal-reverse-date-${journalId}`}
          label={isSheet ? "Reversal Posting Date (optional)" : "Reversal Posting Date (optional, defaults to original / today)"}
        >
          <ErpInput
            id={`journal-reverse-date-${journalId}`}
            name="posting_date"
            type="date"
            noMargin={!isSheet}
            mono
            value={postingDate}
            onChange={(e) => setPostingDate(e.target.value)}
            disabled={submitting}
            className={inputClassName}
          />
        </ErpFormField>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="lg"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </ErpButton>
        ) : null}
        <ErpButton
          type="submit"
          variant="cta"
          size="sm"
          rounded="lg"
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
