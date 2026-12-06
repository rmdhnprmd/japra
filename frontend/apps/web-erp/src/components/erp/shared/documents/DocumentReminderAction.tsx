"use client";

import { useEffect, useState } from "react";
import type { DocumentTraceReminderDto } from "@japra/api-contract";
import { BellRing, CheckCircle2, Clock } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { Spinner } from "@/components/shared/Spinner";
import { extractApiErrorMessage, sendDocumentReminder } from "@/lib/workspace/workspaceClient";

interface DocumentReminderActionProps {
  reminder: DocumentTraceReminderDto;
  onReminded?: (updated: DocumentTraceReminderDto) => void;
  className?: string;
}

function formatShortTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Reusable interactive "Send Reminder" button + 4-hour cooldown indicator for Document Trace stages.
 * Self-contained against POST /api/documents/reminders so any ERP module can reuse it without boilerplate.
 */
export function DocumentReminderAction({
  reminder,
  onReminded,
  className = "",
}: DocumentReminderActionProps) {
  const [state, setState] = useState<DocumentTraceReminderDto>(reminder);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justSentCount, setJustSentCount] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setState(reminder);
      setJustSentCount(null);
      setErrorMessage(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [reminder]);

  const handleSend = async () => {
    if (isSubmitting || !state.can_remind) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await sendDocumentReminder({
        document_type: state.document_type,
        document_id: state.document_id,
        stage_key: state.stage_key,
      });

      if (response.ok && response.data?.data?.reminder) {
        const updated = response.data.data.reminder;
        setState(updated);
        setJustSentCount(response.data.data.recipient_count ?? 1);
        onReminded?.(updated);
        return;
      }

      const errorBody = response.data as unknown as {
        next_available_at?: unknown;
      };

      if (response.status === 429) {
        const nextAvailable =
          typeof errorBody?.next_available_at === "string"
            ? errorBody.next_available_at
            : null;
        const cooldownState: DocumentTraceReminderDto = {
          ...state,
          can_remind: false,
          next_available_at: nextAvailable ?? state.next_available_at,
        };
        setState(cooldownState);
        onReminded?.(cooldownState);
      }

      setErrorMessage(
        extractApiErrorMessage(response.data, "Unable to send reminder right now."),
      );
    } catch {
      setErrorMessage("Network error while sending reminder.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const nextTimeLabel = formatShortTime(state.next_available_at);
  const lastTimeLabel = formatShortTime(state.last_reminded_at);
  const inCooldown = !state.can_remind && state.next_available_at !== null;

  if (!state.can_remind && !inCooldown && !state.last_reminded_at) {
    return null;
  }

  return (
    <div className={`flex flex-col items-start gap-1 sm:items-end ${className}`.trim()}>
      <div className="flex flex-wrap items-center gap-2">
        {state.can_remind ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="lg"
            onClick={handleSend}
            disabled={isSubmitting}
            className="h-8 gap-1.5 px-3 text-xs font-medium"
          >
            {isSubmitting ? (
              <Spinner className="size-3.5" />
            ) : (
              <BellRing className="size-3.5" aria-hidden />
            )}
            <span>{isSubmitting ? "Sending..." : "Send Reminder"}</span>
          </ErpButton>
        ) : inCooldown ? (
          <span
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line/80 bg-surface px-3 text-xs font-medium text-muted"
            title={
              nextTimeLabel
                ? `Next reminder available at ${nextTimeLabel}`
                : "Reminder cooldown active"
            }
          >
            {justSentCount !== null ? (
              <CheckCircle2 className="size-3.5 text-success" aria-hidden />
            ) : (
              <Clock className="size-3.5" aria-hidden />
            )}
            <span>
              {justSentCount !== null
                ? `Reminder sent (${justSentCount})`
                : "Reminded"}
              {nextTimeLabel ? ` · Next at ${nextTimeLabel}` : ""}
            </span>
          </span>
        ) : null}
      </div>

      {state.last_reminded_by && lastTimeLabel ? (
        <span className="text-[10px] text-muted">
          Last reminded at {lastTimeLabel} by {state.last_reminded_by}
        </span>
      ) : null}

      {errorMessage ? (
        <span className="text-[11px] text-danger" role="alert">
          {errorMessage}
        </span>
      ) : null}
    </div>
  );
}
