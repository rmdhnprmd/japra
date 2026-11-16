"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import type { MfaChallengeContext, MfaMethod, MfaVerifyInput } from "@/lib/auth/types";
import { SegmentedTabs, type SegmentedTabOption } from "../primitives/SegmentedTabs";
import { Spinner } from "../primitives/Spinner";
import { LostDeviceRecoveryNotice } from "./LostDeviceRecoveryNotice";
import { MfaChallengeInputs } from "./MfaChallengeInputs";

interface TwoFactorChallengeProps {
  challenge: MfaChallengeContext;
  isPending: boolean;
  onVerify: (input: MfaVerifyInput) => void;
  onOpenSetupPreview?: () => void;
}

const MFA_METHOD_TABS: ReadonlyArray<SegmentedTabOption<MfaMethod>> = [
  {
    id: "totp",
    label: "Authenticator (TOTP)",
    icon: <Smartphone className="size-3.5" aria-hidden />,
  },
  {
    id: "passkey",
    label: "Passkey / FIDO2",
    icon: <KeyRound className="size-3.5" aria-hidden />,
  },
];

export function TwoFactorChallenge({
  challenge,
  isPending,
  onVerify,
  onOpenSetupPreview,
}: TwoFactorChallengeProps) {
  const [method, setMethod] = useState<MfaMethod>("totp");
  const [otpCode, setOtpCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [trustBrowser30d, setTrustBrowser30d] = useState(true);
  const [showLostDevice, setShowLostDevice] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleMethodChange = (nextMethod: MfaMethod) => {
    setMethod(nextMethod);
    if (nextMethod === "passkey") {
      setUseBackupCode(false);
    }
    setValidationError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (method === "passkey") {
      setValidationError(null);
      onVerify({
        identifier: challenge.identifier,
        method: "passkey",
        codeOrRecovery: "webauthn_assertion_ok",
        isBackupCode: false,
        trustBrowser30d,
      });
      return;
    }

    if (useBackupCode) {
      const clean = recoveryCode.trim().toUpperCase();
      if (clean.length < 8) {
        setValidationError("Enter a valid single-use backup code (e.g. JPR-8492-A1).");
        return;
      }
      setValidationError(null);
      onVerify({
        identifier: challenge.identifier,
        method: "totp",
        codeOrRecovery: clean,
        isBackupCode: true,
        trustBrowser30d,
      });
      return;
    }

    if (otpCode.length !== 6) {
      setValidationError("Enter all 6 digits from your authenticator app.");
      return;
    }

    setValidationError(null);
    onVerify({
      identifier: challenge.identifier,
      method: "totp",
      codeOrRecovery: otpCode,
      isBackupCode: false,
      trustBrowser30d,
    });
  };

  return (
    <div className="space-y-5">
      {/* Signed-in identity chip */}
      <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pr-2.5 pl-3">
        <ShieldCheck className="size-3.5 shrink-0 text-accent" aria-hidden />
        <span className="truncate font-mono text-[11px] font-medium text-ink">
          {challenge.identifier}
        </span>
        <span className="rounded-full bg-tint-lavender px-2 py-0.5 text-[10.5px] font-semibold text-[var(--tint-ink-lavender)]">
          {challenge.roleLabel}
        </span>
      </div>

      <div>
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink">
          Two-factor verification
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Enter the 6-digit code from your authenticator app or verify with a hardware Passkey.
        </p>
      </div>

      <SegmentedTabs
        ariaLabel="Two-factor authentication method"
        value={method}
        options={MFA_METHOD_TABS}
        onChange={handleMethodChange}
        size="md"
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <MfaChallengeInputs
          method={method}
          useBackupCode={useBackupCode}
          otpCode={otpCode}
          recoveryCode={recoveryCode}
          tenantName={challenge.tenantName}
          isPending={isPending}
          onOtpChange={(next) => {
            setOtpCode(next);
            if (validationError) setValidationError(null);
          }}
          onRecoveryCodeChange={(next) => {
            setRecoveryCode(next);
            if (validationError) setValidationError(null);
          }}
        />

        {validationError ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {validationError}
          </p>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] text-muted select-none">
          <input
            type="checkbox"
            checked={trustBrowser30d}
            onChange={(event) => setTrustBrowser30d(event.target.checked)}
            className="size-4 rounded border-line-strong accent-[var(--accent)]"
          />
          <span>Trust this browser for 30 days (not on shared POS)</span>
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
        >
          {isPending ? <Spinner className="size-4" /> : null}
          <span>
            {isPending
              ? "Verifying..."
              : method === "passkey"
                ? "Authenticate with Passkey"
                : "Verify & Continue"}
          </span>
          {!isPending ? <ArrowRight className="size-4" aria-hidden /> : null}
        </button>
      </form>

      {/* Secondary recovery links */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-[12.5px]">
        <button
          type="button"
          onClick={() => {
            setMethod("totp");
            setUseBackupCode((prev) => !prev);
            setValidationError(null);
          }}
          className="inline-flex items-center gap-1.5 font-medium text-ink transition-colors hover:text-accent"
        >
          <KeyRound className="size-3.5 text-accent" aria-hidden />
          <span>{useBackupCode ? "Use 6-digit authenticator" : "Use backup recovery code"}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLostDevice((prev) => !prev)}
          className="font-medium text-muted transition-colors hover:text-ink"
        >
          Lost 2FA device?
        </button>
      </div>

      {showLostDevice ? (
        <LostDeviceRecoveryNotice onOpenSetupPreview={onOpenSetupPreview} />
      ) : null}
    </div>
  );
}
