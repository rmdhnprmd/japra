"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";

interface ErpFeedbackAlertsProps {
  blockPayload: StructuredBlockPayload | null;
  onDismissBlock: () => void;
  errorMessage: string | null;
  notice?: string | null;
}

export function ErpFeedbackAlerts({
  blockPayload,
  onDismissBlock,
  errorMessage,
  notice,
}: ErpFeedbackAlertsProps) {
  return (
    <>
      {blockPayload ? (
        <StructuredBlockBanner payload={blockPayload} onDismiss={onDismissBlock} />
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger-ink"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-positive/35 bg-tint-mint px-4 py-3 text-xs text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}
    </>
  );
}
