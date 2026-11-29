"use client";

import type { FormEvent } from "react";
import type { MfaMethod } from "@/lib/auth/types";
import { AuthButton } from "../primitives/AuthButton";
import { AuthField } from "../primitives/AuthField";
import { FormValidationError } from "../primitives/FormValidationError";
import { OtpPinInput } from "../primitives/OtpPinInput";
import { SubmitButton } from "../primitives/SubmitButton";

interface TwoFactorSetupConfirmFormProps {
  method: MfaMethod;
  confirmCode: string;
  validationError: string | null;
  isTrialNudge: boolean;
  isPending: boolean;
  onConfirmCodeChange: (value: string) => void;
  onSkipTrial: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/** Confirmation OTP form and activation/skip actions for 2FA enrollment. */
export function TwoFactorSetupConfirmForm({
  method,
  confirmCode,
  validationError,
  isTrialNudge,
  isPending,
  onConfirmCodeChange,
  onSkipTrial,
  onSubmit,
}: TwoFactorSetupConfirmFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {method === "totp" ? (
        <AuthField
          htmlFor="mfa-setup-totp-0"
          label="Confirm 6-digit authenticator code"
          hint={<span className="text-[11px] text-muted">Required to activate</span>}
        >
          <OtpPinInput
            idPrefix="mfa-setup-totp"
            ariaLabel="Confirm 6-digit authenticator code"
            value={confirmCode}
            onChange={onConfirmCodeChange}
            compact
            disabled={isPending}
          />
        </AuthField>
      ) : null}

      <FormValidationError message={validationError} />

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
        {isTrialNudge ? (
          <AuthButton
            variant="secondary"
            disabled={isPending}
            onClick={onSkipTrial}
            className="flex-1 px-3 text-muted hover:text-ink"
          >
            Skip for now (Trial mode)
          </AuthButton>
        ) : null}
        <SubmitButton
          isPending={isPending}
          size="md"
          label="Verify & Activate 2FA"
          pendingLabel="Activating..."
          className="flex-1"
        />
      </div>
    </form>
  );
}
