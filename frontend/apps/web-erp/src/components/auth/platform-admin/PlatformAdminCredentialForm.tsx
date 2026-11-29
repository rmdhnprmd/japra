"use client";

import type { FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { useValidationError } from "../hooks/useValidationError";
import { AuthFormFooterNote } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { validatePlatformCredentials } from "./platformAdminValidation";

interface PlatformAdminCredentialFormProps {
  email: string;
  password: string;
  isPending: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (cleanEmail: string, password: string) => void;
}

/** Step 1 credential form for internal platform operators. */
export function PlatformAdminCredentialForm({
  email,
  password,
  isPending,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: PlatformAdminCredentialFormProps) {
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validatePlatformCredentials(email, password);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    clearValidationError();
    onSubmit(result.payload.email, result.payload.password);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AuthTextField
        id="platform-email"
        name="email"
        type="email"
        label="Corporate Email (@japra.com / @japra.id)"
        autoComplete="email"
        required
        disabled={isPending}
        value={email}
        onChange={bindClearError(onEmailChange)}
        placeholder="ops@japra.com"
      />

      <PasswordField
        id="platform-password"
        name="password"
        label="Master Password"
        required
        disabled={isPending}
        value={password}
        onChange={bindClearError(onPasswordChange)}
        placeholder="Enter master password"
      />

      <FormValidationError message={validationError} />

      <SubmitButton
        isPending={isPending}
        label="Continue to 2FA Verification"
        pendingLabel="Checking Credentials..."
        rightIcon={<ShieldCheck className="size-4" aria-hidden />}
      />

      <AuthFormFooterNote className="font-mono text-[11px]">
        No public registration · Host-Only cookie · 15-min idle timeout
      </AuthFormFooterNote>
    </form>
  );
}
