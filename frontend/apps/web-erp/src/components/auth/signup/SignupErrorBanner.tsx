"use client";

import { ArrowRight } from "lucide-react";
import type { SignupErrorPayload } from "@/lib/auth/types";
import { AuthLinkButton } from "../primitives/AuthButton";
import {
  DismissibleErrorAlert,
  ErrorBannerFooterStrip,
  formatHttpErrorBadge,
} from "../primitives/DismissibleErrorAlert";

interface SignupErrorBannerProps {
  error: SignupErrorPayload;
  onDismiss: () => void;
}

export function SignupErrorBanner({ error, onDismiss }: SignupErrorBannerProps) {
  const isConflict = error.code === "EMAIL_ALREADY_REGISTERED_GLOBALLY";

  return (
    <DismissibleErrorAlert
      badgeText={formatHttpErrorBadge(error.httpStatus, error.code)}
      title={error.title}
      message={error.message}
      onDismiss={onDismiss}
      className="auth-card-enter"
      footer={
        isConflict ? (
          <ErrorBannerFooterStrip>
            <span className="font-mono text-[10.5px] text-muted">1 Email = 1 Tenant</span>
            <AuthLinkButton href="/login" variant="link" size="xs" className="gap-1 text-[11px]">
              <span>Sign in or reset password</span>
              <ArrowRight className="size-3" aria-hidden />
            </AuthLinkButton>
          </ErrorBannerFooterStrip>
        ) : null
      }
    />
  );
}
