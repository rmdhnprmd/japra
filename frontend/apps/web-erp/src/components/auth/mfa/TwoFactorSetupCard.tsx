"use client";

import { useState, type FormEvent } from "react";
import { Fingerprint, Shield, Smartphone } from "lucide-react";
import type { TwoFactorSetupContext } from "@/lib/auth/types";
import { OtpPinInput } from "../primitives/OtpPinInput";
import { SegmentedTabs, type SegmentedTabOption } from "../primitives/SegmentedTabs";
import { Spinner } from "../primitives/Spinner";
import { RecoveryCodesGrid } from "./RecoveryCodesGrid";
import { TotpEnrollmentBox } from "./TotpEnrollmentBox";

interface TwoFactorSetupCardProps {
  setup: TwoFactorSetupContext;
  isPending: boolean;
  onActivate: (code: string) => void;
  onSkipTrial: () => void;
}

type SetupMethod = "totp" | "passkey";

const SETUP_METHOD_TABS: ReadonlyArray<SegmentedTabOption<SetupMethod>> = [
  {
    id: "totp",
    label: "Authenticator (TOTP)",
    icon: <Smartphone className="size-3.5" aria-hidden />,
  },
  {
    id: "passkey",
    label: "Passkey / FIDO2",
    icon: <Fingerprint className="size-3.5" aria-hidden />,
  },
];

export function TwoFactorSetupCard({
  setup,
  isPending,
  onActivate,
  onSkipTrial,
}: TwoFactorSetupCardProps) {
  const [method, setMethod] = useState<SetupMethod>("totp");
  const [confirmCode, setConfirmCode] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (method === "totp" && confirmCode.length !== 6) {
      setValidationError("Enter the 6-digit code from your authenticator app to activate.");
      return;
    }
    setValidationError(null);
    onActivate(method === "passkey" ? "PASSKEY" : confirmCode);
  };

  const isTrialNudge = setup.mode === "trial_soft_nudge";

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
      {/* Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/25 bg-tint-lavender px-3 py-2">
        <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[var(--tint-ink-lavender)]">
          <Shield className="size-3.5 shrink-0" aria-hidden />
          <span>
            {isTrialNudge
              ? "14-Day Trial Soft-Nudge · Recommended Security"
              : "Mandatory 2FA Activation Required"}
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold text-[var(--tint-ink-lavender)]">
          {isTrialNudge ? "SOFT-NUDGE" : "HARD-ENFORCED"}
        </span>
      </div>

      <div>
        <h1 className="font-display text-[19px] leading-snug font-semibold text-ink">
          Activate Two-Factor Authentication
        </h1>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          Scan QR with your authenticator app, then store your 10 single-use backup recovery codes
          before proceeding.
        </p>
      </div>

      <SegmentedTabs
        ariaLabel="2FA setup method"
        value={method}
        options={SETUP_METHOD_TABS}
        onChange={setMethod}
        size="sm"
      />

      {method === "totp" ? (
        <TotpEnrollmentBox totpSecret={setup.totpSecret} issuerAccount={setup.issuerAccount} />
      ) : (
        <div className="rounded-lg border border-line bg-bg/50 p-3.5 text-[12px] text-muted">
          <p className="font-semibold text-ink">Enroll Hardware Security Key or Platform Passkey</p>
          <p className="mt-1 leading-relaxed">
            Register Touch ID, Windows Hello, or a YubiKey. Store the 10 backup recovery codes below
            before completing enrollment.
          </p>
        </div>
      )}

      <RecoveryCodesGrid issuerAccount={setup.issuerAccount} recoveryCodes={setup.recoveryCodes} />

      {/* Confirm & Activate */}
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        {method === "totp" ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-ink">
                Confirm 6-digit authenticator code
              </span>
              <span className="text-[11px] text-muted">Required to activate</span>
            </div>
            <OtpPinInput
              idPrefix="mfa-setup-totp"
              ariaLabel="Confirm 6-digit authenticator code"
              value={confirmCode}
              onChange={(next) => {
                setConfirmCode(next);
                if (validationError) setValidationError(null);
              }}
              compact
              disabled={isPending}
            />
          </div>
        ) : null}

        {validationError ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {validationError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
          {isTrialNudge ? (
            <button
              type="button"
              disabled={isPending}
              onClick={onSkipTrial}
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
            >
              Skip for now (Trial mode)
            </button>
          ) : null}
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-3 text-[12.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
          >
            {isPending ? <Spinner className="size-3.5" /> : null}
            <span>{isPending ? "Activating..." : "Verify & Activate 2FA"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
