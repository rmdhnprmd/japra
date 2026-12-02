"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { ErpCallout } from "./ErpCallout";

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
        <ErpCallout
          tone="danger"
          size="banner"
          align="center"
          role="alert"
          icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}
        >
          <span>{errorMessage}</span>
        </ErpCallout>
      ) : null}

      {notice ? (
        <ErpCallout
          tone="success"
          size="banner"
          align="center"
          icon={<CheckCircle2 className="size-4 shrink-0" aria-hidden />}
        >
          <span>{notice}</span>
        </ErpCallout>
      ) : null}
    </>
  );
}
