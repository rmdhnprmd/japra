"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import type { MfaChallengeContext, MfaMethod, MfaVerifyInput } from "@/lib/auth/types";
import { useValidationError } from "../hooks/useValidationError";
import { AuthCheckbox } from "../primitives/AuthCheckbox";
import { AuthFormHeader } from "../primitives/AuthFormHeader";
import { FormValidationError } from "../primitives/FormValidationError";
import { SubmitButton } from "../primitives/SubmitButton";
import { LostDeviceRecoveryNotice } from "./LostDeviceRecoveryNotice";
import { MfaChallengeFooter, MfaChallengeIdentityPill } from "./MfaChallengeChrome";
import { MfaChallengeInputs } from "./MfaChallengeInputs";
import { MfaMethodTabs } from "./MfaMethodTabs";
import { resolveMfaVerifyPayload } from "./mfaVerifyValidation";

interface TwoFactorChallengeProps {
  challenge: MfaChallengeContext;
  isPending: boolean;
  onVerify: (input: MfaVerifyInput) => void;
  onOpenSetupPreview?: () => void;
}

export function TwoFactorChallenge({
  challenge,
  isPending,
  onVerify,
  onOpenSetupPreview,
}: TwoFactorChallengeProps) {
  const [method, setMethod] = useState<MfaMethod>("totp");
  const [otpCode, setOtpCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [trustBrowser30d, setTrustBrowser30d] = useState(true);
  const [showLostDevice, setShowLostDevice] = useState(false);
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleMethodChange = (nextMethod: MfaMethod) => {
    setMethod(nextMethod);
    if (nextMethod === "passkey") {
      setUseBackupCode(false);
    }
    clearValidationError();
  };

  const handleToggleBackupCode = () => {
    setMethod("totp");
    setUseBackupCode((prev) => !prev);
    clearValidationError();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const resolution = resolveMfaVerifyPayload({
      identifier: challenge.identifier,
      method,
      useBackupCode,
      otpCode,
      recoveryCode,
      trustBrowser30d,
    });

    if (!resolution.ok) {
      setValidationError(resolution.error);
      return;
    }

    clearValidationError();
    onVerify(resolution.payload);
  };

  return (
    <div className="space-y-5">
      <MfaChallengeIdentityPill
        identifier={challenge.identifier}
        roleLabel={challenge.roleLabel}
      />

      <AuthFormHeader
        title="Two-factor verification"
        description="Enter the 6-digit code from your authenticator app or verify with a hardware Passkey."
      />

      <MfaMethodTabs
        ariaLabel="Two-factor authentication method"
        value={method}
        onChange={handleMethodChange}
        size="md"
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <MfaChallengeInputs
          method={method}
          useBackupCode={useBackupCode}
          otpCode={otpCode}
          recoveryCode={recoveryCode}
          tenantName={challenge.tenantName}
          isPending={isPending}
          onOtpChange={bindClearError(setOtpCode)}
          onRecoveryCodeChange={bindClearError(setRecoveryCode)}
        />

        <FormValidationError message={validationError} />

        <AuthCheckbox checked={trustBrowser30d} onChange={setTrustBrowser30d}>
          Trust this browser for 30 days (not on shared POS)
        </AuthCheckbox>

        <SubmitButton
          isPending={isPending}
          label={method === "passkey" ? "Authenticate with Passkey" : "Verify & Continue"}
          pendingLabel="Verifying..."
          rightIcon={<ArrowRight className="size-4" aria-hidden />}
        />
      </form>

      <MfaChallengeFooter
        useBackupCode={useBackupCode}
        onToggleBackupCode={handleToggleBackupCode}
        onToggleLostDevice={() => setShowLostDevice((prev) => !prev)}
      />

      {showLostDevice ? (
        <LostDeviceRecoveryNotice onOpenSetupPreview={onOpenSetupPreview} />
      ) : null}
    </div>
  );
}
