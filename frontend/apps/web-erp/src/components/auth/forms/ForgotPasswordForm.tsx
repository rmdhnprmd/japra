"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import { useValidationError } from "../hooks/useValidationError";
import { AuthFormHeader } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { SubmitButton } from "../primitives/SubmitButton";
import { validateForgotPassword } from "./loginValidation";
import { ResetLinkSentCard } from "./ResetLinkSentCard";

interface ForgotPasswordFormProps {
  initialEmail?: string;
  sentTo: string | null;
  isPending: boolean;
  onRequestReset: (email: string, turnstileToken?: string | null) => void;
  onBackToSignIn: () => void;
}

export function ForgotPasswordForm({
  initialEmail = "",
  sentTo,
  isPending,
  onRequestReset,
  onBackToSignIn,
}: ForgotPasswordFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleTurnstileToken = useCallback(
    (token: string | null) => {
      setTurnstileToken(token);
      if (token) clearValidationError();
    },
    [clearValidationError],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateForgotPassword(email);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    if (!turnstileToken) {
      setValidationError("Complete the browser security check before sending the reset link.");
      return;
    }
    clearValidationError();
    onRequestReset(result.payload, turnstileToken);
  };

  if (sentTo) {
    return <ResetLinkSentCard sentTo={sentTo} onBackToSignIn={onBackToSignIn} />;
  }

  return (
    <div className="space-y-5">
      <AuthFormHeader
        size="md"
        title="Reset account password"
        description="We will send a 30-minute reset link to your work email. Branch staff without email must request a temporary credential from their Branch Manager or Tenant Admin."
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthTextField
          id="reset-email"
          type="email"
          label="Work email"
          leftIcon={<Mail className="size-4" aria-hidden />}
          required
          disabled={isPending}
          value={email}
          onChange={bindClearError(setEmail)}
          placeholder="budi@kopinusantara.co.id"
        />

        <TurnstileWidget disabled={isPending} onTokenChange={handleTurnstileToken} />

        <FormValidationError message={validationError} />

        <SubmitButton
          isPending={isPending}
          label="Send 30-Minute Reset Link"
          pendingLabel="Sending reset link..."
        />
      </form>
    </div>
  );
}
