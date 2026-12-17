"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useTransition, type FormEvent } from "react";
import { CheckCircle2, KeyRound, Mail, ShieldAlert } from "lucide-react";
import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import { resetPassword } from "@/lib/auth/apiAuthClient";
import { isValidEmailAddress, normalizeEmailAddress } from "../emailValidation";
import { AuthLinkButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";
import { InlineErrorAlert } from "../primitives/DismissibleErrorAlert";
import { AuthFormHeader } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { PasswordStrengthLabel, PasswordStrengthMeter } from "../signup/PasswordStrengthMeter";
import { evaluatePasswordPolicy } from "../signup/passwordPolicy";

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = useMemo(() => (searchParams.get("token") ?? "").trim(), [searchParams]);
  const initialEmail = useMemo(() => (searchParams.get("email") ?? "").trim(), [searchParams]);

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [completedMessage, setCompletedMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const passwordEval = useMemo(() => evaluatePasswordPolicy(password), [password]);

  const handleTurnstileToken = useCallback((nextToken: string | null) => {
    setTurnstileToken(nextToken);
    if (nextToken) {
      setValidationError(null);
    }
  }, []);

  if (!token) {
    return (
      <AuthCard className="space-y-4">
        <div className="inline-flex size-10 items-center justify-center rounded-full bg-danger-soft text-danger">
          <ShieldAlert className="size-5" aria-hidden />
        </div>
        <AuthFormHeader
          size="sm"
          title="Invalid or incomplete reset link"
          description="This password reset link is missing its security token. Request a new 30-minute reset link from the sign-in page."
        />
        <AuthLinkButton href="/login" variant="secondary" fullWidth>
          Return to sign in
        </AuthLinkButton>
      </AuthCard>
    );
  }

  if (completedMessage) {
    return (
      <AuthCard className="space-y-4">
        <div className="inline-flex size-10 items-center justify-center rounded-full bg-tint-mint text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-5" aria-hidden />
        </div>
        <AuthFormHeader
          size="sm"
          title="Password updated"
          description={completedMessage}
        />
        <AuthLinkButton href="/login" variant="primary" fullWidth>
          Sign in with new password
        </AuthLinkButton>
      </AuthCard>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const normalizedEmail = normalizeEmailAddress(email);
    if (!isValidEmailAddress(normalizedEmail)) {
      setValidationError("Enter the work email address associated with this reset link.");
      return;
    }

    if (password.length < 8) {
      setValidationError("Enter a valid new password (10+ strong chars for Tenant Admins, 8+ alphanumeric for Staff).");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Password confirmation does not match.");
      return;
    }

    if (!turnstileToken) {
      setValidationError("Complete the browser security check before resetting your password.");
      return;
    }

    setValidationError(null);
    startTransition(async () => {
      const result = await resetPassword({
        email: normalizedEmail,
        token,
        password,
        password_confirmation: confirmPassword,
        turnstileToken,
      });

      if (!result.ok) {
        setServerError(`[${result.code}] ${result.message}`);
        return;
      }

      setCompletedMessage(result.message);
    });
  }

  return (
    <div className="space-y-5">
      <AuthFormHeader
        size="md"
        title="Set a new password"
        description="Choose a strong new password. All existing sessions and device tokens will be signed out immediately."
      />

      {serverError ? <InlineErrorAlert message={serverError} /> : null}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <AuthTextField
          id="reset-password-email"
          name="email"
          type="email"
          label="Work email"
          leftIcon={<Mail className="size-4" aria-hidden />}
          autoComplete="email"
          required
          disabled={isPending}
          value={email}
          onChange={(next) => {
            setEmail(next);
            setValidationError(null);
          }}
          placeholder="budi@kopinusantara.co.id"
        />

        <PasswordField
          id="reset-password-new"
          name="password"
          label="New password"
          labelAction={
            <PasswordStrengthLabel
              passwordLength={password.length}
              evaluation={passwordEval}
            />
          }
          autoComplete="new-password"
          required
          disabled={isPending}
          value={password}
          onChange={(next) => {
            setPassword(next);
            setValidationError(null);
          }}
          placeholder="At least 10 characters for Admin"
        >
          <PasswordStrengthMeter
            evaluation={passwordEval}
            showChecklist={password.length > 0}
          />
        </PasswordField>

        <PasswordField
          id="reset-password-confirm"
          name="password_confirmation"
          label="Confirm new password"
          autoComplete="new-password"
          required
          disabled={isPending}
          value={confirmPassword}
          onChange={(next) => {
            setConfirmPassword(next);
            setValidationError(null);
          }}
          placeholder="Re-enter your new password"
        />

        <TurnstileWidget disabled={isPending} onTokenChange={handleTurnstileToken} />

        <FormValidationError message={validationError} />

        <SubmitButton
          isPending={isPending}
          label="Reset Password & Revoke Sessions"
          pendingLabel="Updating password..."
          rightIcon={<KeyRound className="size-4" aria-hidden />}
        />

        <div className="pt-1 text-center">
          <AuthLinkButton
            href="/login"
            variant="ghost"
            size="xs"
            className="text-muted hover:text-ink"
          >
            Back to sign in
          </AuthLinkButton>
        </div>
      </form>
    </div>
  );
}
