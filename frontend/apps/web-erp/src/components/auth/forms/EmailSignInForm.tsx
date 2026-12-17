"use client";

import { useCallback, useState, type FormEvent } from "react";
import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import type { EmailSignInInput, SsoProvider } from "@/lib/auth/types";
import { useValidationError } from "../hooks/useValidationError";
import { AuthButton, AuthLinkButton } from "../primitives/AuthButton";
import { AuthCheckbox } from "../primitives/AuthCheckbox";
import { AuthDivider, AuthFormFooterNote, AuthFormHeader } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { DEMO_SIGNIN_DEFAULTS, validateEmailSignIn } from "./loginValidation";
import { SsoProviderButtons } from "./SsoProviderButtons";

interface EmailSignInFormProps {
  initialEmail?: string;
  isPending: boolean;
  onSubmitEmail: (input: EmailSignInInput) => void;
  onSelectSso: (provider: SsoProvider) => void;
  onForgotPassword: () => void;
}

export function EmailSignInForm({
  initialEmail = DEMO_SIGNIN_DEFAULTS.email,
  isPending,
  onSubmitEmail,
  onSelectSso,
  onForgotPassword,
}: EmailSignInFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(true);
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
    const result = validateEmailSignIn({ email, password, rememberDevice });
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    if (!turnstileToken) {
      setValidationError("Complete the browser security check before signing in.");
      return;
    }
    clearValidationError();
    onSubmitEmail({ ...result.payload, turnstileToken });
  };

  return (
    <div className="space-y-5">
      <AuthFormHeader
        title="Welcome back"
        description="Multi-branch ERP, POS & Separation of Duties for modern operations."
      />

      <SsoProviderButtons disabled={isPending} onSelectSso={onSelectSso} />

      <AuthDivider label="OR WITH WORK EMAIL" />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthTextField
          id="auth-work-email"
          name="email"
          type="email"
          label="Work email"
          autoComplete="email"
          required
          disabled={isPending}
          value={email}
          onChange={bindClearError(setEmail)}
          placeholder="name@company.co.id"
        />

        <PasswordField
          id="auth-password"
          name="password"
          label="Password"
          labelAction={
            <AuthButton
              variant="ghost"
              size="xs"
              onClick={onForgotPassword}
              className="hover:bg-transparent hover:text-accent"
            >
              Forgot password?
            </AuthButton>
          }
          required
          disabled={isPending}
          value={password}
          onChange={bindClearError(setPassword)}
          placeholder="Your password"
        />

        <TurnstileWidget disabled={isPending} onTokenChange={handleTurnstileToken} />

        <FormValidationError message={validationError} />

        <AuthCheckbox checked={rememberDevice} onChange={setRememberDevice}>
          Keep me signed in on this device
        </AuthCheckbox>

        <SubmitButton
          isPending={isPending}
          label="Sign In to Workspace"
          pendingLabel="Signing in..."
        />
      </form>

      <AuthFormFooterNote>
        New to JapraERP?{" "}
        <AuthLinkButton href="/signup" variant="link" size="xs" className="text-[12.5px]">
          Start 14-day free trial
        </AuthLinkButton>
      </AuthFormFooterNote>
    </div>
  );
}
