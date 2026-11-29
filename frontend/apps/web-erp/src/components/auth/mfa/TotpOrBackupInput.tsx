"use client";

import type { ReactNode } from "react";
import { AuthField } from "../primitives/AuthField";
import { AuthTextField } from "../primitives/AuthTextField";
import { OtpPinInput } from "../primitives/OtpPinInput";

interface TotpOrBackupInputProps {
  idPrefix: string;
  backupId: string;
  useBackupCode: boolean;
  totpValue: string;
  backupValue: string;
  totpLabel: string;
  totpHint?: ReactNode;
  backupLabel: string;
  backupHint?: ReactNode;
  backupPlaceholder: string;
  backupInputClassName?: string;
  disabled?: boolean;
  compact?: boolean;
  required?: boolean;
  onTotpChange: (value: string) => void;
  onBackupChange: (value: string) => void;
}

/** Shared 6-digit TOTP PIN or single-use backup recovery code input switcher. */
export function TotpOrBackupInput({
  idPrefix,
  backupId,
  useBackupCode,
  totpValue,
  backupValue,
  totpLabel,
  totpHint,
  backupLabel,
  backupHint,
  backupPlaceholder,
  backupInputClassName,
  disabled = false,
  compact = false,
  required = false,
  onTotpChange,
  onBackupChange,
}: TotpOrBackupInputProps) {
  if (useBackupCode) {
    return (
      <AuthTextField
        id={backupId}
        name="recoveryCode"
        type="text"
        inputMode="text"
        label={backupLabel}
        hint={backupHint}
        autoComplete="one-time-code"
        required={required}
        disabled={disabled}
        value={backupValue}
        onChange={(next) => onBackupChange(next.toUpperCase())}
        placeholder={backupPlaceholder}
        inputClassName={backupInputClassName}
      />
    );
  }

  return (
    <AuthField
      htmlFor={`${idPrefix}-0`}
      label={totpLabel}
      hint={totpHint}
      className="space-y-2"
    >
      <OtpPinInput
        idPrefix={idPrefix}
        ariaLabel={totpLabel}
        value={totpValue}
        onChange={onTotpChange}
        splitDash
        compact={compact}
        disabled={disabled}
      />
    </AuthField>
  );
}
