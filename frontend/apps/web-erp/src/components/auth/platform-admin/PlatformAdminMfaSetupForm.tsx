"use client";

import type { FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import type { PlatformMfaSetupChallenge } from "@/lib/auth/apiAuthClient";
import { useValidationError } from "../hooks/useValidationError";
import { RecoveryCodesGrid } from "../mfa/RecoveryCodesGrid";
import { TotpEnrollmentBox } from "../mfa/TotpEnrollmentBox";
import { AuthField } from "../primitives/AuthField";
import { AuthSummaryList } from "../primitives/AuthSummaryList";
import { FormValidationError } from "../primitives/FormValidationError";
import { OtpPinInput } from "../primitives/OtpPinInput";
import { SubmitButton } from "../primitives/SubmitButton";
import { validatePlatformMfaCode } from "./platformAdminValidation";

interface PlatformAdminMfaSetupFormProps {
  setup: PlatformMfaSetupChallenge;
  code: string;
  isPending: boolean;
  onCodeChange: (value: string) => void;
  onSubmit: (normalizedCode: string) => void;
}

/** First-login mandatory TOTP + recovery code enrollment form for newly provisioned platform admins. */
export function PlatformAdminMfaSetupForm({
  setup,
  code,
  isPending,
  onCodeChange,
  onSubmit,
}: PlatformAdminMfaSetupFormProps) {
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validatePlatformMfaCode(code, false);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    clearValidationError();
    onSubmit(result.payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AuthSummaryList
        className="rounded-xl"
        rows={[
          {
            label: "Operator",
            value: setup.fullName,
            valueClassName: "font-medium",
          },
          {
            label: "Role",
            value: setup.platformRole,
            valueClassName: "font-mono font-semibold",
          },
          {
            label: "Email",
            value: setup.email,
            valueClassName: "font-mono text-[11px] text-muted",
          },
        ]}
      />

      <TotpEnrollmentBox
        totpSecret={setup.totpSecret}
        otpAuthUri={setup.otpAuthUri}
        issuerAccount={setup.issuerAccount}
      />

      <RecoveryCodesGrid
        issuerAccount={setup.issuerAccount}
        recoveryCodes={setup.recoveryCodes}
      />

      <AuthField
        htmlFor="platform-mfa-setup-0"
        label="Confirm 6-Digit Authenticator Code"
        hint={<span className="text-[11px] text-muted">Required to enter Console</span>}
      >
        <OtpPinInput
          idPrefix="platform-mfa-setup"
          ariaLabel="Confirm 6-digit authenticator code"
          value={code}
          onChange={bindClearError(onCodeChange)}
          compact
          disabled={isPending}
        />
      </AuthField>

      <FormValidationError message={validationError} />

      <SubmitButton
        isPending={isPending}
        label="Activate 2FA & Enter Console"
        pendingLabel="Activating..."
        rightIcon={<ShieldCheck className="size-4" aria-hidden />}
      />
    </form>
  );
}
