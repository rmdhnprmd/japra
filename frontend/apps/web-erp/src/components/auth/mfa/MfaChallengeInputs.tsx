"use client";

import { Fingerprint } from "lucide-react";
import type { MfaMethod } from "@/lib/auth/types";
import { OtpPinInput } from "../primitives/OtpPinInput";
import { TotpCountdownBadge } from "./TotpCountdownBadge";

interface MfaChallengeInputsProps {
  method: MfaMethod;
  useBackupCode: boolean;
  otpCode: string;
  recoveryCode: string;
  tenantName: string;
  isPending: boolean;
  onOtpChange: (value: string) => void;
  onRecoveryCodeChange: (value: string) => void;
}

export function MfaChallengeInputs({
  method,
  useBackupCode,
  otpCode,
  recoveryCode,
  tenantName,
  isPending,
  onOtpChange,
  onRecoveryCodeChange,
}: MfaChallengeInputsProps) {
  if (method === "passkey") {
    return (
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-tint-lavender text-[var(--tint-ink-lavender)]">
            <Fingerprint className="size-5" aria-hidden />
          </span>
          <div className="text-[12.5px]">
            <p className="font-semibold text-ink">Verify with WebAuthn / FIDO2</p>
            <p className="mt-1 leading-relaxed text-muted">
              Use Touch ID, Face ID, Windows Hello, or a hardware security key bound to{" "}
              <span className="font-mono text-ink">{tenantName}</span>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (useBackupCode) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="auth-recovery-code" className="text-[12.5px] font-medium text-ink">
            Single-use backup recovery code
          </label>
          <span className="font-mono text-[11px] text-muted">10 codes issued at setup</span>
        </div>
        <input
          id="auth-recovery-code"
          type="text"
          autoComplete="one-time-code"
          disabled={isPending}
          value={recoveryCode}
          onChange={(event) => onRecoveryCodeChange(event.target.value.toUpperCase())}
          placeholder="JPR-8492-A1"
          className="h-11 w-full rounded-lg border border-line-strong bg-surface px-3.5 font-mono text-[14px] font-semibold tracking-wider text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none disabled:opacity-50"
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-ink">
          6-digit authentication code
        </span>
        <TotpCountdownBadge />
      </div>
      <OtpPinInput
        idPrefix="mfa-totp"
        ariaLabel="6-digit authentication code"
        value={otpCode}
        onChange={onOtpChange}
        splitDash
        disabled={isPending}
      />
    </div>
  );
}

