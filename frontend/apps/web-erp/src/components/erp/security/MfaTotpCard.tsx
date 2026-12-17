"use client";

import type { MfaSetupPayloadDto, MfaStepUpCredentialPayload } from "@japra/api-contract";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { TotpQrCode } from "@/components/shared/TotpQrCode";
import {
  enableProfileMfa,
  extractApiErrorMessage,
  resetProfileMfa,
  setupProfileMfa,
} from "@/lib/workspace/workspaceClient";
import { MfaStepUpReauthModal, type MfaStepUpMode } from "./MfaStepUpReauthModal";

interface MfaTotpCardProps {
  isMfaEnabled: boolean;
  isTenantAdmin: boolean;
  hasOnlinePin: boolean;
  canResetMfa: boolean;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function MfaTotpCard({
  isMfaEnabled,
  isTenantAdmin,
  hasOnlinePin,
  canResetMfa,
  onBeforeSubmit,
  onError,
  onSuccess,
}: MfaTotpCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [mfaSetup, setMfaSetup] = useState<MfaSetupPayloadDto | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [stepUpMode, setStepUpMode] = useState<MfaStepUpMode | null>(null);
  const [stepUpError, setStepUpError] = useState<string | null>(null);

  async function handleStartMfa() {
    if (isMfaEnabled) {
      setStepUpError(null);
      setStepUpMode("reenroll");
      return;
    }

    await runMutation(() => setupProfileMfa(), {
      errorFallback: "Failed to start 2FA setup.",
      onError: (res) => onError(res.data, "Failed to start 2FA setup."),
      onSuccess: (res) => {
        setMfaSetup(res.data);
      },
    });
  }

  async function handleConfirmStepUp(payload: MfaStepUpCredentialPayload) {
    setStepUpError(null);

    if (stepUpMode === "reset") {
      await runMutation(() => resetProfileMfa(payload), {
        errorFallback: "Failed to verify credentials for 2FA reset.",
        onError: (res) => {
          const msg = extractApiErrorMessage(res.data, "Failed to verify credentials for 2FA reset.", res.status);
          setStepUpError(msg);
          onError(res.data, msg);
        },
        onSuccess: async () => {
          setStepUpMode(null);
          setMfaSetup(null);
          setMfaCode("");
          await onSuccess("2FA (TOTP) has been reset. You can enroll a new authenticator anytime.");
        },
      });
      return;
    }

    await runMutation(() => setupProfileMfa(payload), {
      errorFallback: "Failed to verify credentials for 2FA re-enrollment.",
      onError: (res) => {
        const msg = extractApiErrorMessage(res.data, "Failed to verify credentials for 2FA re-enrollment.", res.status);
        setStepUpError(msg);
        onError(res.data, msg);
      },
      onSuccess: (res) => {
        setStepUpMode(null);
        setMfaSetup(res.data);
      },
    });
  }

  async function handleEnableMfa(e: FormEvent) {
    e.preventDefault();
    await runMutation(() => enableProfileMfa(mfaCode), {
      errorFallback: "Invalid 6-digit TOTP code.",
      onError: (res) => onError(res.data, "Invalid 6-digit TOTP code."),
      onSuccess: async () => {
        setMfaSetup(null);
        setMfaCode("");
        await onSuccess("Enabled 2FA (TOTP) for your account.");
      },
    });
  }

  return (
    <>
      <ErpFormSectionCard
        icon={ShieldCheck}
        iconClassName="text-positive"
        title="Two-Factor Authentication (2FA TOTP)"
        headerBorder={false}
        className="space-y-3"
        actions={
          <ErpStatusBadge tone={isMfaEnabled ? "mint" : "peach"}>
            {isMfaEnabled ? "ACTIVE" : "INACTIVE"}
          </ErpStatusBadge>
        }
      >
        <p className="text-xs text-muted">
          Required for 7 sensitive Tenant Admin actions (paid plan activation, Hard Cap changes,
          Reopen Period, Force Decommission, and Auditor Email rotation).
        </p>

        {!mfaSetup ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpButton
              variant="secondary"
              disabled={isPending}
              onClick={handleStartMfa}
              className="min-h-9 font-semibold"
            >
              {isMfaEnabled ? "Regenerate 2FA Secret" : "Start 2FA Setup"}
            </ErpButton>

            {isMfaEnabled && canResetMfa ? (
              <ErpButton
                variant="danger"
                disabled={isPending}
                onClick={() => {
                  setStepUpError(null);
                  setStepUpMode("reset");
                }}
                className="min-h-9 font-semibold"
              >
                Reset 2FA
              </ErpButton>
            ) : null}
          </div>
        ) : (
          <form
            onSubmit={handleEnableMfa}
            className="space-y-3 rounded-xl border border-line bg-bg/70 p-3.5 text-xs"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <TotpQrCode otpAuthUri={mfaSetup.otpauth_uri} size={144} />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[11.5px] leading-relaxed text-muted">
                  Scan this QR code with Google Authenticator, Authy, or 1Password. If you cannot
                  scan, enter the manual secret key below.
                </p>
                <div>
                  <p className="text-[11px] text-muted">Manual Secret Key:</p>
                  <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                    <span className="truncate font-mono text-xs font-semibold text-accent">
                      {mfaSetup.secret}
                    </span>
                    <ErpCopyButton
                      value={mfaSetup.secret}
                      ariaLabel="Copy TOTP secret key"
                      className="hover:bg-bg"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-[11px] text-muted">10 Recovery Codes (store in a safe place):</p>
              <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[10.5px] text-ink">
                {mfaSetup.recovery_codes.map((c) => (
                  <span key={c} className="rounded bg-surface px-2 py-0.5">
                    {c}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <ErpPinInput
                type="text"
                required
                noMargin
                maxLength={6}
                value={mfaCode}
                onValueChange={setMfaCode}
                placeholder="6-digit code"
                className="w-36 bg-surface"
              />
              <ErpButton
                type="submit"
                variant="cta"
                disabled={isPending || mfaCode.length !== 6}
                className="min-h-9"
              >
                Verify &amp; Enable
              </ErpButton>
            </div>
          </form>
        )}
      </ErpFormSectionCard>

      <MfaStepUpReauthModal
        open={stepUpMode !== null}
        mode={stepUpMode ?? "reenroll"}
        canUseOnlinePin={isTenantAdmin && hasOnlinePin}
        submitting={isPending}
        errorMessage={stepUpError}
        onClose={() => {
          setStepUpMode(null);
          setStepUpError(null);
        }}
        onConfirm={handleConfirmStepUp}
      />
    </>
  );
}
