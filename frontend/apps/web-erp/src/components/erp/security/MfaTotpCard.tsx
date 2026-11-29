"use client";

import type { MfaSetupPayloadDto } from "@japra/api-contract";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { enableProfileMfa, setupProfileMfa } from "@/lib/workspace/workspaceClient";

interface MfaTotpCardProps {
  isMfaEnabled: boolean;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function MfaTotpCard({
  isMfaEnabled,
  onBeforeSubmit,
  onError,
  onSuccess,
}: MfaTotpCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [mfaSetup, setMfaSetup] = useState<MfaSetupPayloadDto | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  async function handleStartMfa() {
    await runMutation(() => setupProfileMfa(), {
      errorFallback: "Failed to start 2FA setup.",
      onError: (res) => onError(res.data, "Failed to start 2FA setup."),
      onSuccess: (res) => {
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
        <ErpButton
          variant="secondary"
          disabled={isPending}
          onClick={handleStartMfa}
          className="min-h-9 font-semibold"
        >
          {isMfaEnabled ? "Regenerate 2FA Secret" : "Start 2FA Setup"}
        </ErpButton>
      ) : (
        <form
          onSubmit={handleEnableMfa}
          className="space-y-3 rounded-xl border border-line bg-bg/70 p-3.5 text-xs"
        >
          <div>
            <p className="text-[11px] text-muted">Secret Key (Authenticator App):</p>
            <p className="mt-0.5 break-all font-mono text-xs font-semibold text-accent">
              {mfaSetup.secret}
            </p>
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
            <ErpInput
              type="text"
              required
              mono
              noMargin
              maxLength={6}
              inputMode="numeric"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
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
  );
}
