"use client";

import { useState, type FormEvent } from "react";
import type { MfaMethod, TwoFactorSetupContext } from "@/lib/auth/types";
import { useValidationError } from "../hooks/useValidationError";
import { AuthCard } from "../primitives/AuthCard";
import { AuthFormHeader } from "../primitives/AuthFormHeader";
import { MfaMethodTabs } from "./MfaMethodTabs";
import { validateMfaToken } from "./mfaVerifyValidation";
import { RecoveryCodesGrid } from "./RecoveryCodesGrid";
import { TotpEnrollmentBox } from "./TotpEnrollmentBox";
import { TwoFactorSetupConfirmForm } from "./TwoFactorSetupConfirmForm";
import { PasskeyEnrollmentBox, SetupModeBanner } from "./TwoFactorSetupSections";

interface TwoFactorSetupCardProps {
  setup: TwoFactorSetupContext;
  isPending: boolean;
  onActivate: (code: string) => void;
  onSkipTrial: () => void;
}

export function TwoFactorSetupCard({
  setup,
  isPending,
  onActivate,
  onSkipTrial,
}: TwoFactorSetupCardProps) {
  const [method, setMethod] = useState<MfaMethod>("totp");
  const [confirmCode, setConfirmCode] = useState("");
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleMethodChange = (nextMethod: MfaMethod) => {
    setMethod(nextMethod);
    clearValidationError();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (method === "totp") {
      const token = validateMfaToken({ rawCode: confirmCode, isBackupCode: false });
      if (!token.ok) {
        setValidationError("Enter the 6-digit code from your authenticator app to activate.");
        return;
      }
    }
    clearValidationError();
    onActivate(method === "passkey" ? "PASSKEY" : confirmCode.trim());
  };

  const isTrialNudge = setup.mode === "trial_soft_nudge";

  return (
    <AuthCard className="space-y-4">
      <SetupModeBanner isTrialNudge={isTrialNudge} />

      <AuthFormHeader
        size="xs"
        title="Activate Two-Factor Authentication"
        description="Scan QR with your authenticator app, then store your 10 single-use backup recovery codes before proceeding."
      />

      <MfaMethodTabs
        ariaLabel="2FA setup method"
        value={method}
        onChange={handleMethodChange}
        size="sm"
        passkeyIcon="fingerprint"
      />

      {method === "totp" ? (
        <TotpEnrollmentBox
          totpSecret={setup.totpSecret}
          otpAuthUri={setup.otpAuthUri}
          issuerAccount={setup.issuerAccount}
        />
      ) : (
        <PasskeyEnrollmentBox />
      )}

      <RecoveryCodesGrid issuerAccount={setup.issuerAccount} recoveryCodes={setup.recoveryCodes} />

      <TwoFactorSetupConfirmForm
        method={method}
        confirmCode={confirmCode}
        validationError={validationError}
        isTrialNudge={isTrialNudge}
        isPending={isPending}
        onConfirmCodeChange={bindClearError(setConfirmCode)}
        onSkipTrial={onSkipTrial}
        onSubmit={handleSubmit}
      />
    </AuthCard>
  );
}
