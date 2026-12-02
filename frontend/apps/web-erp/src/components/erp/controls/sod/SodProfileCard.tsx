"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { toggleSingleOwnerOverride, updateSodProfile } from "@/lib/workspace/workspaceClient";
import { SingleOwnerOverrideRow, SodDowngradeCard } from "./SodProfileSubcards";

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
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });
  const [downgradePin, setDowngradePin] = useState("");
  const [downgradeReason, setDowngradeReason] = useState("");

  async function handleSodProfileChange(target: "STRICT" | "LIGHT") {
    await runMutation(
      () =>
        updateSodProfile({
          target_profile: target,
          online_pin: target === "LIGHT" ? downgradePin.trim() : undefined,
          reason: target === "LIGHT" ? downgradeReason.trim() : undefined,
        }),
      {
        errorFallback: "Failed to update SoD profile.",
        onError: (res) => onError(res.data, "Failed to update SoD profile."),
        onSuccess: async () => {
          setDowngradePin("");
          setDowngradeReason("");
          await onSuccess(
            `Updated SoD profile to ${target} and recorded the change in the Activity Log.`,
            true,
          );
        },
      },
    );
  }

  async function handleToggleSingleOwnerOverride(enabled: boolean) {
    await runMutation(() => toggleSingleOwnerOverride(enabled), {
      errorFallback: "Failed to update Single-Owner Override setting.",
      onError: (res) => onError(res.data, "Failed to update Single-Owner Override setting."),
      onSuccess: async () => {
        await onSuccess(
          enabled
            ? "Enabled Single-Owner Override. Self-approvals require a Tenant Admin Online PIN and a written reason."
            : "Disabled Single-Owner Override.",
          false,
        );
      },
    });
  }

  return (
    <ErpFormSectionCard
      icon={ShieldCheck}
      iconClassName="text-accent"
      title="SoD Profile & Single-Owner Override"
      description={
        <>
          PT entities stay locked on the <strong>STRICT</strong> profile. CV entities can downgrade to{" "}
          <strong>LIGHT</strong> with 2FA, an Online PIN, a verified Auditor Email, and a written reason.
        </>
      }
      headerBorder={false}
      className="space-y-4"
    >

      {tenant.entity_type === "PT" ? (
        <ErpCallout
          tone="neutral"
          size="sm"
          icon={<Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />}
          className="text-xs"
        >
          <strong>PT</strong> legal entities remain permanently locked on the <strong>STRICT</strong>{" "}
          profile under JapraERP anti-fraud governance policy.
        </ErpCallout>
      ) : null}

      {capabilities.can_upgrade_sod_profile ? (
        <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
          <p className="font-semibold text-ink">Upgrade to STRICT Profile</p>
          <p className="mt-1 text-muted">
            Blocks combined Manager + Cashier roles and disables Single-Owner Override immediately.
          </p>
          <ErpButton
            disabled={isPending}
            onClick={() => handleSodProfileChange("STRICT")}
            className="mt-2.5 min-h-9 px-3"
          >
            Enable STRICT Profile
          </ErpButton>
        </div>
      ) : null}

      {capabilities.can_downgrade_sod_profile ? (
        <SodDowngradeCard
          isPending={isPending}
          pin={downgradePin}
          reason={downgradeReason}
          onPinChange={setDowngradePin}
          onReasonChange={setDowngradeReason}
          onDowngrade={() => handleSodProfileChange("LIGHT")}
        />
      ) : null}

      {tenant.sod_profile === "LIGHT" ? (
        <SingleOwnerOverrideRow
          enabled={tenant.single_owner_override_enabled}
          isPending={isPending}
          onToggle={() => handleToggleSingleOwnerOverride(!tenant.single_owner_override_enabled)}
        />
      ) : null}
    </ErpFormSectionCard>
  );
}
