"use client";

import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { AuthTextField } from "../primitives/AuthTextField";
import { SubmitButton } from "../primitives/SubmitButton";
import { ResetLinkSentCard } from "./ResetLinkSentCard";

interface ForgotPasswordFormProps {
  initialEmail?: string;
  sentTo: string | null;
  isPending: boolean;
  onRequestReset: (email: string) => void;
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
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = email.trim();
    if (!clean || !clean.includes("@")) {
      setError("Enter the work email registered to your workspace.");
      return;
    }
    setError(null);
    onRequestReset(clean);
  };

  if (sentTo) {
    return <ResetLinkSentCard sentTo={sentTo} onBackToSignIn={onBackToSignIn} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[26px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink">
          Reset account password
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          We will send a 30-minute reset link to your work email. Branch staff without email must
          request a temporary credential from their Branch Manager or Tenant Admin.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthTextField
          id="reset-email"
          type="email"
          label="Work email"
          leftIcon={<Mail className="size-4" aria-hidden />}
          required
          disabled={isPending}
          value={email}
          onChange={(next) => {
            setEmail(next);
            if (error) setError(null);
          }}
          placeholder="budi@kopinusantara.co.id"
        />

        {error ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {error}
          </p>
        ) : null}

        <SubmitButton
          isPending={isPending}
          label="Send 30-Minute Reset Link"
          pendingLabel="Sending reset link..."
        />
      </form>
    </div>
  );
}
