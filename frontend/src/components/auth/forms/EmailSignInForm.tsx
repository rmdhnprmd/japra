"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { EmailSignInInput, SsoProvider } from "@/lib/auth/types";
import { AuthTextField } from "../primitives/AuthTextField";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { SsoProviderButtons } from "./SsoProviderButtons";

interface EmailSignInFormProps {
  initialEmail?: string;
  isPending: boolean;
  onSubmitEmail: (input: EmailSignInInput) => void;
  onSelectSso: (provider: SsoProvider) => void;
  onForgotPassword: () => void;
}

export function EmailSignInForm({
  initialEmail = "budi@kopinusantara.co.id",
  isPending,
  onSubmitEmail,
  onSelectSso,
  onForgotPassword,
}: EmailSignInFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setValidationError("Enter a valid work email address.");
      return;
    }
    if (password.length < 8) {
      setValidationError("Password must be at least 8 characters (10+ for Tenant Admins).");
      return;
    }
    setValidationError(null);
    onSubmitEmail({
      email: trimmedEmail,
      password,
      rememberDevice,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink">
          Welcome back
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Multi-branch ERP, POS &amp; Separation of Duties for modern operations.
        </p>
      </div>

      <SsoProviderButtons disabled={isPending} onSelectSso={onSelectSso} />

      <div className="flex items-center gap-3" aria-hidden>
        <div className="h-px flex-1 bg-line" />
        <span className="font-mono text-[10px] tracking-wider text-muted">OR WITH WORK EMAIL</span>
        <div className="h-px flex-1 bg-line" />
      </div>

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
          onChange={(next) => {
            setEmail(next);
            if (validationError) setValidationError(null);
          }}
          placeholder="name@company.co.id"
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-ink">
              Password
            </label>
            <button
              type="button"
              onClick={onForgotPassword}
              className="text-[12px] font-medium text-muted transition-colors hover:text-accent"
            >
              Forgot password?
            </button>
          </div>
          <PasswordField
            id="auth-password"
            name="password"
            required
            disabled={isPending}
            value={password}
            onChange={(next) => {
              setPassword(next);
              if (validationError) setValidationError(null);
            }}
            placeholder="Your password"
          />
        </div>

        {validationError ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {validationError}
          </p>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] text-muted select-none">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(event) => setRememberDevice(event.target.checked)}
            className="size-4 rounded border-line-strong accent-[var(--accent)]"
          />
          <span>Keep me signed in on this device</span>
        </label>

        <SubmitButton
          isPending={isPending}
          label="Sign In to Workspace"
          pendingLabel="Signing in..."
        />
      </form>

      <div className="flex items-center justify-center gap-1.5 pt-1 text-[12.5px] text-muted">
        <Sparkles className="size-3.5 text-accent" aria-hidden />
        <span>New to JapraERP?</span>
        <Link
          href="/#cta"
          className="font-medium text-ink underline-offset-4 hover:text-accent hover:underline"
        >
          Start 14-day free trial
        </Link>
      </div>
    </div>
  );
}
