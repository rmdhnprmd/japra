"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { StaffCredentialMode } from "@/lib/auth/types";
import { OtpPinInput } from "../../primitives/OtpPinInput";
import { PasswordField } from "../../primitives/PasswordField";

interface StaffCredentialSectionProps {
  credentialMode: StaffCredentialMode;
  pin: string;
  password: string;
  disabled: boolean;
  onChangeMode: (mode: StaffCredentialMode) => void;
  onChangePin: (value: string) => void;
  onChangePassword: (value: string) => void;
}

const CREDENTIAL_MODES: ReadonlyArray<{ id: StaffCredentialMode; label: string }> = [
  { id: "password", label: "Password" },
  { id: "pos_pin", label: "6-Digit POS PIN" },
];

export function StaffCredentialSection({
  credentialMode,
  pin,
  password,
  disabled,
  onChangeMode,
  onChangePin,
  onChangePassword,
}: StaffCredentialSectionProps) {
  const [showTempPinHelp, setShowTempPinHelp] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-ink">Credential</span>
        <div
          role="group"
          aria-label="Credential type"
          className="inline-flex rounded-md border border-line bg-surface-2 p-0.5"
        >
          {CREDENTIAL_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeMode(mode.id)}
              className={cn(
                "rounded px-2.5 py-1 text-[11.5px] transition-colors",
                credentialMode === mode.id
                  ? "bg-surface font-semibold text-ink shadow-xs"
                  : "font-medium text-muted hover:text-ink",
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {credentialMode === "pos_pin" ? (
        <OtpPinInput
          idPrefix="staff-pos-pin"
          ariaLabel="6-digit POS PIN"
          value={pin}
          onChange={onChangePin}
          masked
          compact
          disabled={disabled}
        />
      ) : (
        <PasswordField
          id="staff-password"
          name="staffPassword"
          disabled={disabled}
          value={password}
          onChange={onChangePassword}
          placeholder="Min. 8 alphanumeric characters"
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-muted">Min. 8 chars (Password) · 6 digits (POS PIN)</span>
        <button
          type="button"
          onClick={() => setShowTempPinHelp((prev) => !prev)}
          className="font-medium text-muted transition-colors hover:text-accent"
        >
          Temp PIN via Admin
        </button>
      </div>

      {showTempPinHelp ? (
        <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[11.5px] leading-relaxed text-muted">
          Ask your Branch Manager (<span className="font-medium text-ink">HR &amp; Payroll &gt; Staff</span>) or Tenant Admin (<span className="font-medium text-ink">Workspace &gt; Members</span>) to issue a single-use temporary credential.
        </p>
      ) : null}
    </div>
  );
}

