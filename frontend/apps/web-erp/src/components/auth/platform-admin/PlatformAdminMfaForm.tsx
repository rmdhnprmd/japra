"use client";

import type { FormEvent } from "react";
import { Lock } from "lucide-react";
import type { PlatformLoginChallenge } from "@/lib/auth/apiAuthClient";
import { useValidationError } from "../hooks/useValidationError";
import { TotpOrBackupInput } from "../mfa/TotpOrBackupInput";
import { AuthCheckbox } from "../primitives/AuthCheckbox";
import { AuthSummaryList } from "../primitives/AuthSummaryList";
import { FormValidationError } from "../primitives/FormValidationError";
import { SubmitButton } from "../primitives/SubmitButton";
import { validatePlatformMfaCode } from "./platformAdminValidation";

interface PlatformAdminMfaFormProps {
  challenge: PlatformLoginChallenge;
  mfaCode: string;
  isBackupCode: boolean;
  isPending: boolean;
  onMfaCodeChange: (value: string) => void;
  onToggleBackupCode: (value: boolean) => void;
  onSubmit: (normalizedCode: string) => void;
}

/** Step 2 mandatory TOTP or backup-code verification form for platform operators. */
export function PlatformAdminMfaForm({
  challenge,
  mfaCode,
  isBackupCode,
  isPending,
  onMfaCodeChange,
  onToggleBackupCode,
  onSubmit,
}: PlatformAdminMfaFormProps) {
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleToggleBackup = (checked: boolean) => {
    clearValidationError();
    onToggleBackupCode(checked);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validatePlatformMfaCode(mfaCode, isBackupCode);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    clearValidationError();
    onSubmit(result.payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <AuthSummaryList
        className="rounded-xl"
        rows={[
          {
            label: "Operator",
            value: challenge.fullName,
            valueClassName: "font-medium",
          },
          {
            label: "Role",
            value: challenge.platformRole,
            valueClassName: "font-mono font-semibold",
          },
          {
            label: "Email",
            value: challenge.email,
            valueClassName: "font-mono text-[11px] text-muted",
          },
        ]}
      />

      <TotpOrBackupInput
        idPrefix="platform-mfa"
        backupId="platform-mfa"
        useBackupCode={isBackupCode}
        totpValue={mfaCode}
        backupValue={mfaCode}
        totpLabel="6-Digit Authenticator Code (TOTP)"
        backupLabel="Backup Recovery Code"
        backupPlaceholder="JPR-XXXX-XXXX"
        compact
        required
        disabled={isPending}
        onTotpChange={bindClearError(onMfaCodeChange)}
        onBackupChange={bindClearError(onMfaCodeChange)}
      />

      <FormValidationError message={validationError} />

      <AuthCheckbox checked={isBackupCode} onChange={handleToggleBackup} disabled={isPending}>
        Use backup recovery code
      </AuthCheckbox>

      <SubmitButton
        isPending={isPending}
        label="Verify 2FA & Enter Console"
        pendingLabel="Verifying..."
        rightIcon={<Lock className="size-4" aria-hidden />}
      />
    </form>
  );
}
