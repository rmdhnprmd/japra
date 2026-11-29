"use client";

import { Fingerprint } from "lucide-react";
import type { MfaMethod } from "@/lib/auth/types";
import { AuthInfoCallout } from "../primitives/AuthInfoCallout";
import { TotpCountdownBadge } from "./TotpCountdownBadge";
import { TotpOrBackupInput } from "./TotpOrBackupInput";

interface MfaChallengeInputsProps {
  method: MfaMethod;
  useBackupCode: boolean;
  otpCode: string;
  recoveryCode: string;
  tenantName: string;
  isPending: boolean;
  onOtpChange: (value: string) => void;
  onRecoveryCodeChange: (value: string) => void;
}

export function MfaChallengeInputs({
  method,
  useBackupCode,
  otpCode,
  recoveryCode,
  tenantName,
  isPending,
  onOtpChange,
  onRecoveryCodeChange,
}: MfaChallengeInputsProps) {
  if (method === "passkey") {
    return (
      <AuthInfoCallout
        density="relaxed"
        iconSize="md"
        icon={<Fingerprint className="size-5" aria-hidden />}
        title="Verify with WebAuthn / FIDO2"
        description={
          <>
            Use Touch ID, Face ID, Windows Hello, or a hardware security key bound to{" "}
            <span className="font-mono text-ink">{tenantName}</span>.
          </>
        }
      />
    );
  }

  return (
    <TotpOrBackupInput
      idPrefix="mfa-totp"
      backupId="auth-recovery-code"
      useBackupCode={useBackupCode}
      totpValue={otpCode}
      backupValue={recoveryCode}
      totpLabel="6-digit authentication code"
      totpHint={<TotpCountdownBadge />}
      backupLabel="Single-use backup recovery code"
      backupHint="10 codes issued at setup"
      backupPlaceholder="JPR-8492-A1"
      backupInputClassName="text-[14px] font-semibold tracking-wider placeholder:text-muted/60"
      disabled={isPending}
      onTotpChange={onOtpChange}
      onBackupChange={onRecoveryCodeChange}
    />
  );
}
