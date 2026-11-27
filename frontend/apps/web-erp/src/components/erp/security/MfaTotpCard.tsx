"use client";

import type { MfaSetupPayloadDto } from "@japra/api-contract";
import { ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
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
  const [isPending, startTransition] = useTransition();
  const [mfaSetup, setMfaSetup] = useState<MfaSetupPayloadDto | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  function handleStartMfa() {
    onBeforeSubmit();
    startTransition(async () => {
      const res = await setupProfileMfa();
      if (!res.ok) {
        onError(res.data, "Failed to start 2FA setup.");
        return;
      }
      setMfaSetup(res.data);
    });
  }

  function handleEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await enableProfileMfa(mfaCode);
      if (!res.ok) {
        onError(res.data, "Invalid 6-digit TOTP code.");
        return;
      }
      setMfaSetup(null);
      setMfaCode("");
      await onSuccess("Enabled 2FA (TOTP) for your account.");
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
          <ShieldCheck className="size-4 text-positive" aria-hidden />
          <span>Two-Factor Authentication (2FA TOTP)</span>
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
            isMfaEnabled
              ? "bg-tint-mint text-[var(--tint-ink-mint)]"
              : "bg-tint-peach text-[var(--tint-ink-peach)]"
          }`}
        >
          {isMfaEnabled ? "ACTIVE" : "INACTIVE"}
        </span>
      </div>
      <p className="text-xs text-muted">
        Required for 7 sensitive Tenant Admin actions (paid plan activation, Hard Cap changes,
        Reopen Period, Force Decommission, and Auditor Email rotation).
      </p>

      {!mfaSetup ? (
        <button
          type="button"
          disabled={isPending}
          onClick={handleStartMfa}
          className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-4 text-xs font-semibold text-ink hover:border-accent"
        >
          {isMfaEnabled ? "Regenerate 2FA Secret" : "Start 2FA Setup"}
        </button>
      ) : (
        <form onSubmit={handleEnableMfa} className="space-y-3 rounded-xl border border-line bg-bg/70 p-3.5 text-xs">
          <div>
            <p className="text-[11px] text-muted">Secret Key (Authenticator App):</p>
            <p className="mt-0.5 break-all font-mono text-xs font-semibold text-accent">{mfaSetup.secret}</p>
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
            <input
              type="text"
              required
              maxLength={6}
              inputMode="numeric"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
              placeholder="6-digit code"
              className="w-36 rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs text-ink"
            />
            <button
              type="submit"
              disabled={isPending || mfaCode.length !== 6}
              className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
            >
              Verify &amp; Enable
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
