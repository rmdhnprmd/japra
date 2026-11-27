"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { Lock, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleSingleOwnerOverride, updateSodProfile } from "@/lib/workspace/workspaceClient";

interface SodProfileCardProps {
  tenant: ControlsOverviewDto["tenant"];
  capabilities: ControlsOverviewDto["capabilities"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string, refreshWorkspace?: boolean) => Promise<void> | void;
}

export function SodProfileCard({
  tenant,
  capabilities,
  onBeforeAction,
  onError,
  onSuccess,
}: SodProfileCardProps) {
  const [isPending, startTransition] = useTransition();
  const [downgradePin, setDowngradePin] = useState("");
  const [downgradeReason, setDowngradeReason] = useState("");

  function handleSodProfileChange(target: "STRICT" | "LIGHT") {
    onBeforeAction();
    startTransition(async () => {
      const res = await updateSodProfile({
        target_profile: target,
        online_pin: target === "LIGHT" ? downgradePin.trim() : undefined,
        reason: target === "LIGHT" ? downgradeReason.trim() : undefined,
      });
      if (!res.ok) {
        onError(res.data, "Failed to update SoD profile.");
        return;
      }
      setDowngradePin("");
      setDowngradeReason("");
      await onSuccess(`Updated SoD profile to ${target} and recorded the change in the Activity Log.`, true);
    });
  }

  function handleToggleSingleOwnerOverride(enabled: boolean) {
    onBeforeAction();
    startTransition(async () => {
      const res = await toggleSingleOwnerOverride(enabled);
      if (!res.ok) {
        onError(res.data, "Failed to update Single-Owner Override setting.");
        return;
      }
      await onSuccess(
        enabled
          ? "Enabled Single-Owner Override. Self-approvals require a Tenant Admin Online PIN and a written reason."
          : "Disabled Single-Owner Override.",
        false,
      );
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <ShieldCheck className="size-4 text-accent" aria-hidden />
          <span>SoD Profile &amp; Single-Owner Override</span>
        </h2>
        <p className="mt-1 text-xs text-muted">
          PT entities stay locked on the <strong>STRICT</strong> profile. CV entities can downgrade to{" "}
          <strong>LIGHT</strong> with 2FA, an Online PIN, a verified Auditor Email, and a written reason.
        </p>
      </div>

      {tenant.entity_type === "PT" ? (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
          <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>
            <strong>PT</strong> legal entities remain permanently locked on the <strong>STRICT</strong>{" "}
            profile under JapraERP anti-fraud governance policy.
          </span>
        </div>
      ) : null}

      {capabilities.can_upgrade_sod_profile ? (
        <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
          <p className="font-semibold text-ink">Upgrade to STRICT Profile</p>
          <p className="mt-1 text-muted">
            Blocks combined Manager + Cashier roles and disables Single-Owner Override immediately.
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSodProfileChange("STRICT")}
            className="mt-2.5 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:opacity-90"
          >
            Enable STRICT Profile
          </button>
        </div>
      ) : null}

      {capabilities.can_downgrade_sod_profile ? (
        <div className="space-y-2.5 rounded-xl border border-warning/35 bg-tint-peach/40 p-3.5 text-xs">
          <p className="font-semibold text-ink">CV Profile Downgrade: STRICT → LIGHT</p>
          <p className="text-[11.5px] text-muted">
            Requires active 2FA, no active 24-hour PIN cooling period, a verified Auditor Email,
            Tenant Admin Online PIN, and a permanent written reason (at least 15 characters).
          </p>
          <input
            type="password"
            inputMode="numeric"
            value={downgradePin}
            onChange={(e) => setDowngradePin(e.target.value)}
            placeholder="Tenant Admin Online PIN (6–8 digits)"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
          />
          <textarea
            rows={2}
            value={downgradeReason}
            onChange={(e) => setDowngradeReason(e.target.value)}
            placeholder="Enter operational reason for downgrading CV SoD profile (min. 15 characters)..."
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
          />
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSodProfileChange("LIGHT")}
            className="inline-flex min-h-9 items-center rounded-lg border border-warning/40 bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            Downgrade to LIGHT Profile
          </button>
        </div>
      ) : null}

      {tenant.sod_profile === "LIGHT" ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
          <div>
            <p className="font-semibold text-ink">Single-Owner Override (LIGHT Profile)</p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Allow owners to approve their own transactions up to the Hard Cap with a Tenant Admin
              PIN and an Auditor Email alert.
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleToggleSingleOwnerOverride(!tenant.single_owner_override_enabled)}
            className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition ${
              tenant.single_owner_override_enabled
                ? "border border-positive/40 bg-tint-mint text-[var(--tint-ink-mint)]"
                : "border border-line bg-surface text-ink hover:bg-surface-3"
            }`}
          >
            {tenant.single_owner_override_enabled ? "Enabled (Disable)" : "Enable"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
