"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { useState } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { ErpBanner, type ErpBannerTone } from "./ErpBanner";

interface ErpFeedbackAlertsProps {
  blockPayload: StructuredBlockPayload | null;
  onDismissBlock: () => void;
  errorMessage: string | null;
  onDismissError?: () => void;
  notice?: string | null;
  onDismissNotice?: () => void;
  variant?: "inline" | "flush";
}

function DismissibleFeedbackBanner({
  tone,
  variant,
  role,
  message,
  onDismiss,
}: {
  tone: ErpBannerTone;
  variant: "inline" | "flush";
  role: "alert" | "status";
  message: string;
  onDismiss?: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <ErpBanner
      tone={tone}
      variant={variant}
      role={role}
      onDismiss={() => {
        if (onDismiss) {
          onDismiss();
        } else {
          setDismissed(true);
        }
      }}
    >
      {message}
    </ErpBanner>
  );
}

export function ErpFeedbackAlerts({
  blockPayload,
  onDismissBlock,
  errorMessage,
  onDismissError,
  notice,
  onDismissNotice,
  variant = "inline",
}: ErpFeedbackAlertsProps) {
  return (
    <>
      {blockPayload ? (
        <StructuredBlockBanner
          key={`block:${blockPayload.rule_code}:${blockPayload.user_message}`}
          payload={blockPayload}
          variant={variant}
          onDismiss={onDismissBlock}
        />
      ) : null}

      {errorMessage ? (
        <DismissibleFeedbackBanner
          key={`error:${errorMessage}`}
          tone="danger"
          variant={variant}
          role="alert"
          message={errorMessage}
          onDismiss={onDismissError}
        />
      ) : null}

      {notice ? (
        <DismissibleFeedbackBanner
          key={`notice:${notice}`}
          tone="success"
          variant={variant}
          role="status"
          message={notice}
          onDismiss={onDismissNotice}
        />
      ) : null}
    </>
  );
}
