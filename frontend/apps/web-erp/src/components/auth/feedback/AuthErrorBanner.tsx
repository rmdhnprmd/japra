"use client";

import type { AuthErrorPayload } from "@/lib/auth/types";
import { MfaGateAlert } from "./MfaGateAlert";
import { StandardErrorAlert } from "./StandardErrorAlert";

interface AuthErrorBannerProps {
  error: AuthErrorPayload;
  onDismiss: () => void;
  onReturnToWorkspace?: () => void;
  onStartMfaSetup?: () => void;
}

export function AuthErrorBanner({
  error,
  onDismiss,
  onReturnToWorkspace,
  onStartMfaSetup,
}: AuthErrorBannerProps) {
  if (error.code === "MFA_SETUP_REQUIRED") {
    return (
      <MfaGateAlert
        error={error}
        onDismiss={onDismiss}
        onReturnToWorkspace={onReturnToWorkspace}
        onStartMfaSetup={onStartMfaSetup}
      />
    );
  }

  return <StandardErrorAlert error={error} onDismiss={onDismiss} />;
}
