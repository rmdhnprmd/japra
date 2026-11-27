"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { MailCheck } from "lucide-react";
import { useState, useTransition } from "react";
import {
  cancelAuditorEmailRotation,
  registerOrRotateAuditorEmail,
  verifyAuditorEmailCode,
} from "@/lib/workspace/workspaceClient";
import { AuditorStatusBox } from "./AuditorStatusBox";
import { AuditorVerifyCodeForm } from "./AuditorVerifyCodeForm";

interface AuditorEmailCardProps {
  tenant: ControlsOverviewDto["tenant"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function AuditorEmailCard({
  tenant,
  onBeforeAction,
  onError,
  onSuccess,
}: AuditorEmailCardProps) {
  const [isPending, startTransition] = useTransition();
  const [auditorInput, setAuditorInput] = useState("");
  const [auditorPin, setAuditorPin] = useState("");
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeAction();
    setDevCodeHint(null);
    startTransition(async () => {
      const res = await registerOrRotateAuditorEmail({
        auditor_email: auditorInput.trim(),
        online_pin: auditorPin.trim() || undefined,
      });
      if (!res.ok) {
        onError(res.data, "Failed to save Auditor Email.");
        return;
      }
      if (typeof res.data.dev_verification_code === "string") {
        setDevCodeHint(res.data.dev_verification_code);
      }
      setAuditorPin("");
      await onSuccess(String(res.data.message ?? "Updated Auditor Email."));
    });
  }

  function handleVerify(code: string): Promise<boolean> {
    onBeforeAction();
    return new Promise((resolve) => {
      startTransition(async () => {
        const res = await verifyAuditorEmailCode(code);
        if (!res.ok) {
          onError(res.data, "Invalid verification code.");
          resolve(false);
          return;
        }
        setDevCodeHint(null);
        await onSuccess(
          "Verified Auditor Email. Independent oversight is now active.",
        );
        resolve(true);
      });
    });
  }

  function handleCancelRotation() {
    onBeforeAction();
    startTransition(async () => {
      const res = await cancelAuditorEmailRotation();
      if (!res.ok) {
        onError(res.data, "Failed to cancel Auditor Email rotation.");
        return;
      }
      await onSuccess("Canceled 72-hour Auditor Email rotation. The existing auditor address remains active.");
    });
  }

  const showPinField =
    tenant.auditor_email_status === "VERIFIED" ||
    tenant.auditor_email_status === "ROTATION_PENDING";
  const showVerifyForm =
    tenant.auditor_email_status === "PENDING_VERIFICATION" ||
    tenant.auditor_email_status === "ROTATION_PENDING";

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <MailCheck className="size-4 text-accent" aria-hidden />
            <span>Secondary Oversight / Auditor Email</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            Must differ from the Tenant Admin email. Receives high-priority alerts for loosened
            limits, overrides, and period reopens. Rotating a verified address requires a 72-hour
            security delay.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold ${
            tenant.auditor_email_status === "VERIFIED"
              ? "bg-tint-mint text-[var(--tint-ink-mint)]"
              : tenant.auditor_email_status === "ROTATION_PENDING"
                ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                : "bg-surface-2 text-muted"
          }`}
        >
          {tenant.auditor_email_status}
        </span>
      </div>

      <AuditorStatusBox
        tenant={tenant}
        isPending={isPending}
        onCancelRotation={handleCancelRotation}
      />

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-[11.5px] font-medium text-ink">
            {tenant.auditor_email_status === "VERIFIED"
              ? "Rotate Auditor Email (72-Hour Delay)"
              : "Independent Auditor Email"}
          </label>
          <input
            type="email"
            required
            value={auditorInput}
            onChange={(e) => setAuditorInput(e.target.value)}
            placeholder="auditor@external-firm.com"
            className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          />
        </div>

        {showPinField ? (
          <div>
            <label className="block text-[11.5px] font-medium text-ink">
              Tenant Admin Online PIN (6–8 digits, required for rotation)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={auditorPin}
              onChange={(e) => setAuditorPin(e.target.value)}
              placeholder="••••••"
              className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
            />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {tenant.auditor_email_status === "VERIFIED"
            ? "Request Rotation (72 Hours)"
            : "Register & Send Verification Code"}
        </button>
      </form>

      {showVerifyForm ? (
        <AuditorVerifyCodeForm
          isPending={isPending}
          devCodeHint={devCodeHint}
          onVerify={handleVerify}
        />
      ) : null}
    </section>
  );
}
