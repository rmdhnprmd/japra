"use client";

import type { MfaStepUpCredentialPayload } from "@japra/api-contract";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";

export type MfaStepUpMode = "reenroll" | "reset";

interface MfaStepUpReauthModalProps {
  open: boolean;
  mode: MfaStepUpMode;
  canUseOnlinePin: boolean;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (payload: MfaStepUpCredentialPayload) => Promise<void> | void;
}

/**
 * Step-up credential re-authentication modal required before rotating or resetting an active 2FA setup (L2-AUTH-04).
 */
export function MfaStepUpReauthModal({
  open,
  mode,
  canUseOnlinePin,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: MfaStepUpReauthModalProps) {
  const [authMethod, setAuthMethod] = useState<"password" | "online_pin">("password");
  const [currentPassword, setCurrentPassword] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveMethod = canUseOnlinePin ? authMethod : "password";

  function handleExited() {
    setAuthMethod("password");
    setCurrentPassword("");
    setOnlinePin("");
    setLocalError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLocalError(null);

    if (effectiveMethod === "online_pin") {
      if (!/^\d{6,8}$/.test(onlinePin.trim())) {
        setLocalError("Enter your 6 to 8 digit Tenant Admin Online PIN.");
        return;
      }
      await onConfirm({ online_pin: onlinePin.trim() });
      return;
    }

    if (currentPassword.length === 0) {
      setLocalError("Enter your current account password to continue.");
      return;
    }

    await onConfirm({ current_password: currentPassword });
  }

  const isReset = mode === "reset";

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={handleExited}
      titleId="mfa-step-up-reauth-title"
      title={isReset ? "Confirm Identity to Reset 2FA" : "Confirm Identity to Regenerate 2FA"}
      subtitle={
        isReset
          ? "Step-up verification is required before disabling your current 2FA configuration."
          : "Verify your password or Online PIN before generating a new TOTP secret and recovery codes."
      }
      panelClassName="w-full max-w-md"
      bodyClassName="space-y-4 p-5 sm:p-6"
      errorMessage={localError ?? errorMessage}
      onSubmit={handleSubmit}
      submitLabel={isReset ? "Verify & Reset 2FA" : "Verify & Continue"}
      submitVariant={isReset ? "danger" : "cta"}
      submitIcon={<ShieldCheck className="size-4" aria-hidden />}
      submitting={submitting}
    >
      {canUseOnlinePin ? (
        <div className="flex gap-2 rounded-xl border border-line bg-bg/60 p-1">
          <ErpButton
            type="button"
            variant={effectiveMethod === "password" ? "primary" : "ghost"}
            size="sm"
            onClick={() => {
              setAuthMethod("password");
              setLocalError(null);
            }}
            className="flex-1 justify-center gap-1.5"
          >
            <Lock className="size-3.5" aria-hidden />
            <span>Password</span>
          </ErpButton>
          <ErpButton
            type="button"
            variant={effectiveMethod === "online_pin" ? "primary" : "ghost"}
            size="sm"
            onClick={() => {
              setAuthMethod("online_pin");
              setLocalError(null);
            }}
            className="flex-1 justify-center gap-1.5"
          >
            <KeyRound className="size-3.5" aria-hidden />
            <span>Online PIN</span>
          </ErpButton>
        </div>
      ) : null}

      {effectiveMethod === "online_pin" ? (
        <ErpFormField
          htmlFor="mfa-stepup-online-pin"
          label="Tenant Admin Online PIN (6–8 digits)"
          size="compact"
        >
          <ErpPinInput
            id="mfa-stepup-online-pin"
            value={onlinePin}
            onValueChange={(next) => {
              setOnlinePin(next);
              setLocalError(null);
            }}
            placeholder="••••••"
            disabled={submitting}
          />
        </ErpFormField>
      ) : (
        <ErpFormField
          htmlFor="mfa-stepup-current-password"
          label="Current Account Password"
          size="compact"
        >
          <ErpInput
            id="mfa-stepup-current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setLocalError(null);
            }}
            placeholder="Enter your password"
            disabled={submitting}
          />
        </ErpFormField>
      )}
    </ErpSheetModal>
  );
}
