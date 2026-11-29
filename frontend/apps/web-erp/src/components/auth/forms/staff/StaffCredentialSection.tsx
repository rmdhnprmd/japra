"use client";

import { useState } from "react";
import type { StaffCredentialMode } from "@/lib/auth/types";
import { AuthButton } from "../../primitives/AuthButton";
import { AuthField } from "../../primitives/AuthField";
import { AuthInfoCallout } from "../../primitives/AuthInfoCallout";
import { OtpPinInput } from "../../primitives/OtpPinInput";
import { PasswordField } from "../../primitives/PasswordField";
import { SegmentedTabs, type SegmentedTabOption } from "../../primitives/SegmentedTabs";

interface StaffCredentialSectionProps {
  credentialMode: StaffCredentialMode;
  pin: string;
  password: string;
  disabled: boolean;
  onChangeMode: (mode: StaffCredentialMode) => void;
  onChangePin: (value: string) => void;
  onChangePassword: (value: string) => void;
}

const CREDENTIAL_MODES: ReadonlyArray<SegmentedTabOption<StaffCredentialMode>> = [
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
      <AuthField
        htmlFor={credentialMode === "pos_pin" ? "staff-pos-pin-0" : "staff-password"}
        label="Credential"
        className="space-y-2"
        hint={
          <SegmentedTabs
            ariaLabel="Credential type"
            layout="inline"
            size="xs"
            value={credentialMode}
            options={CREDENTIAL_MODES}
            onChange={onChangeMode}
          />
        }
      >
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
      </AuthField>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-muted">Min. 8 chars (Password) · 6 digits (POS PIN)</span>
        <AuthButton
          variant="ghost"
          size="xs"
          onClick={() => setShowTempPinHelp((prev) => !prev)}
          className="text-[11.5px] hover:bg-transparent hover:text-accent"
        >
          Temp PIN via Admin
        </AuthButton>
      </div>

      {showTempPinHelp ? (
        <AuthInfoCallout
          surface="muted"
          density="compact"
          className="px-3 py-2"
          description={
            <>
              Ask your Branch Manager (
              <span className="font-medium text-ink">HR &amp; Payroll &gt; Staff</span>) or Tenant
              Admin (<span className="font-medium text-ink">Workspace &gt; Members</span>) to issue
              a single-use temporary credential.
            </>
          }
        />
      ) : null}
    </div>
  );
}
