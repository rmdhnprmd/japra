"use client";

import { AuthButton } from "../primitives/AuthButton";
import { AuthInfoCallout } from "../primitives/AuthInfoCallout";

interface LostDeviceRecoveryNoticeProps {
  onOpenSetupPreview?: () => void;
}

export function LostDeviceRecoveryNotice({ onOpenSetupPreview }: LostDeviceRecoveryNoticeProps) {
  return (
    <AuthInfoCallout
      title="Enterprise Single-Owner Recovery (PRD 12 §2.4)"
      description="If a sole Tenant Admin loses both 2FA device and all 10 backup recovery codes, account unlock requires manual legal verification (Director KTP, NIB, SIUP, Notarial Deed) by Japra platform compliance."
      action={
        onOpenSetupPreview ? (
          <AuthButton variant="link" size="xs" onClick={onOpenSetupPreview}>
            Preview 2FA Enrollment &amp; Recovery Codes →
          </AuthButton>
        ) : null
      }
    />
  );
}

