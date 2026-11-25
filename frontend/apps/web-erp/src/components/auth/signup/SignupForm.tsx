"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { AuthTextField } from "../primitives/AuthTextField";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { formatPlanIntentLabel } from "./passwordPolicy";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";
import { SignupErrorBanner } from "./SignupErrorBanner";
import { TurnstileWidget } from "./TurnstileWidget";
import type { useSignupFlow } from "./useSignupFlow";

type SignupFlow = ReturnType<typeof useSignupFlow>;

export function SignupForm({ flow }: { flow: SignupFlow }) {
  const { passwordEval } = flow;
  const strengthTagColor =
    passwordEval.score === 4
      ? "text-positive"
      : passwordEval.score === 3
        ? "text-accent"
        : passwordEval.score >= 1
          ? "text-danger"
          : "text-muted";

  return (
    <div className="space-y-5">
      <div>
        <div
          data-ptx-eyebrow=""
          className="mb-3 inline-flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-accent"
        >
          <Sparkles className="size-3" aria-hidden />
          <span>14-DAY FREE TRIAL · NO CREDIT CARD</span>
          {flow.planIntent !== "trial" ? (
            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[9.5px] text-accent">
              {formatPlanIntentLabel(flow.planIntent).toUpperCase()}
            </span>
          ) : null}
        </div>

        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink">
          Create your JapraERP workspace
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Run multi-branch ERP, POS, and approval controls in minutes.
        </p>
      </div>

      {flow.serverError ? (
        <SignupErrorBanner error={flow.serverError} onDismiss={flow.handleDismissError} />
      ) : null}

      <form onSubmit={flow.handleSubmit} className="space-y-3.5" noValidate>
        <AuthTextField
          id="signup-full-name"
          name="full_name"
          type="text"
          label="Full name"
          autoComplete="name"
          required
          disabled={flow.isPending}
          value={flow.fullName}
          onChange={flow.handleFullNameChange}
          placeholder="Budi Santoso"
          inputClassName="font-sans"
        />

        <AuthTextField
          id="signup-work-email"
          name="email"
          type="email"
          label="Work email"
          hint={
            <span className="font-mono text-[10.5px] font-medium text-muted">
              1 Email = 1 Tenant
            </span>
          }
          autoComplete="email"
          required
          disabled={flow.isPending}
          value={flow.email}
          onChange={flow.handleEmailChange}
          placeholder="budi@kopinusantara.co.id"
        />

        <div className="space-y-1.5">
          <label htmlFor="signup-phone" className="block text-[12.5px] font-medium text-ink">
            WhatsApp or phone
          </label>
          <div className="flex h-11 overflow-hidden rounded-lg border border-line-strong bg-surface focus-within:border-accent">
            <span
              aria-hidden
              className="inline-flex shrink-0 items-center border-r border-line bg-surface-2 px-3 font-mono text-[12.5px] font-semibold text-muted"
            >
              +62
            </span>
            <input
              id="signup-phone"
              name="phone_number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              required
              disabled={flow.isPending}
              value={flow.phoneInput}
              onChange={(event) => flow.handlePhoneChange(event.target.value)}
              placeholder="812-3456-7890"
              className="h-full w-full bg-transparent px-3 font-mono text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="signup-password" className="text-[12.5px] font-medium text-ink">
              Password
            </label>
            {flow.password.length > 0 ? (
              <span className={`font-mono text-[11px] font-semibold ${strengthTagColor}`}>
                {passwordEval.isValid
                  ? `${passwordEval.label} · ${flow.password.length} chars`
                  : `${passwordEval.label} · ${passwordEval.missingHint}`}
              </span>
            ) : null}
          </div>
          <PasswordField
            id="signup-password"
            name="password"
            autoComplete="new-password"
            required
            disabled={flow.isPending}
            value={flow.password}
            onChange={flow.handlePasswordChange}
            placeholder="At least 10 characters"
          />
          <PasswordStrengthMeter
            evaluation={passwordEval}
            showChecklist={flow.showPasswordChecklist}
          />
        </div>

        <TurnstileWidget disabled={flow.isPending} onTokenChange={flow.handleTurnstileToken} />

        <div className="space-y-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-[12px] leading-snug text-muted select-none">
            <input
              type="checkbox"
              checked={flow.uupdpAccepted}
              disabled={flow.isPending}
              onChange={(event) => flow.handleConsentChange(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 rounded border-line-strong accent-[var(--accent)]"
            />
            <span>
              I accept the{" "}
              <Link
                href="/about"
                className="font-medium text-ink underline-offset-2 hover:underline"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/about"
                className="font-medium text-ink underline-offset-2 hover:underline"
              >
                Privacy Policy
              </Link>{" "}
              under UU PDP.
            </span>
          </label>
          {flow.consentError ? (
            <p role="alert" className="pl-6.5 text-[11.5px] font-medium text-danger">
              {flow.consentError}
            </p>
          ) : null}
        </div>

        {flow.validationError ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {flow.validationError}
          </p>
        ) : null}

        <SubmitButton
          isPending={flow.isPending}
          label="Start 14-Day Free Trial"
          pendingLabel="Creating workspace..."
        />
      </form>

      <p className="text-center text-[12.5px] text-muted">
        Already have a workspace?{" "}
        <Link href="/login" className="font-medium text-accent transition-colors hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

