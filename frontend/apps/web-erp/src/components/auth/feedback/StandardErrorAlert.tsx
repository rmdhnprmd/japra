"use client";

import { Ban, ShieldAlert } from "lucide-react";
import type { AuthErrorPayload } from "@/lib/auth/types";
import {
  DismissibleErrorAlert,
  ErrorBannerFooterStrip,
  formatHttpErrorBadge,
} from "../primitives/DismissibleErrorAlert";

interface StandardErrorAlertProps {
  error: AuthErrorPayload;
  onDismiss: () => void;
}

export function StandardErrorAlert({ error, onDismiss }: StandardErrorAlertProps) {
  const Icon = error.code === "SUBSCRIPTION_HARD_SUSPENDED" ? Ban : ShieldAlert;

  return (
    <DismissibleErrorAlert
      badgeText={formatHttpErrorBadge(error.httpStatus, error.code)}
      title={error.title}
      message={error.message}
      icon={Icon}
      onDismiss={onDismiss}
      footer={
        error.metaLabel && error.metaValue ? (
          <ErrorBannerFooterStrip className="font-mono text-[10.5px]">
            <span className="text-muted">{error.metaLabel}</span>
            <span className="font-semibold text-ink">{error.metaValue}</span>
          </ErrorBannerFooterStrip>
        ) : null
      }
    />
  );
}
