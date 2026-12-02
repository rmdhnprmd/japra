"use client";

import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpPinInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SodDowngradeCardProps {
  isPending: boolean;
  pin: string;
  reason: string;
  onPinChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onDowngrade: () => void;
}

export function SodDowngradeCard({
  isPending,
  pin,
  reason,
  onPinChange,
  onReasonChange,
  onDowngrade,
}: SodDowngradeCardProps) {
  return (
    <ErpCallout tone="warningSoft" className="space-y-2.5 p-3.5">
      <p className="font-semibold text-ink">CV Profile Downgrade: STRICT → LIGHT</p>
      <p className="text-[11.5px] text-muted">
        Requires active 2FA, no active 24-hour PIN cooling period, a verified Auditor Email,
        Tenant Admin Online PIN, and a permanent written reason (at least 15 characters).
      </p>
      <ErpFormField htmlFor="sod-downgrade-pin" label="Tenant Admin Online PIN" size="compact">
        <ErpPinInput
          id="sod-downgrade-pin"
          noMargin
          value={pin}
          onValueChange={onPinChange}
          placeholder="Tenant Admin Online PIN (6–8 digits)"
          className="bg-surface"
        />
      </ErpFormField>
      <ErpFormField htmlFor="sod-downgrade-reason" label="Written Downgrade Reason" size="compact">
        <ErpTextarea
          id="sod-downgrade-reason"
          noMargin
          rows={2}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Enter operational reason for downgrading CV SoD profile (min. 15 characters)..."
          className="bg-surface"
        />
      </ErpFormField>
      <ErpButton
        variant="secondary"
        disabled={isPending}
        onClick={onDowngrade}
        className="min-h-9 border-warning/40 bg-surface px-3 font-semibold"
      >
        Downgrade to LIGHT Profile
      </ErpButton>
    </ErpCallout>
  );
}

interface SingleOwnerOverrideRowProps {
  enabled: boolean;
  isPending: boolean;
  onToggle: () => void;
}

export function SingleOwnerOverrideRow({
  enabled,
  isPending,
  onToggle,
}: SingleOwnerOverrideRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
      <div>
        <p className="font-semibold text-ink">Single-Owner Override (LIGHT Profile)</p>
        <p className="mt-0.5 text-[11.5px] text-muted">
          Allow owners to approve their own transactions up to the Hard Cap with a Tenant Admin PIN
          and an Auditor Email alert.
        </p>
      </div>
      <ErpButton
        variant="secondary"
        disabled={isPending}
        onClick={onToggle}
        className={`min-h-9 shrink-0 px-3 font-semibold ${
          enabled
            ? "border-positive/40 bg-tint-mint text-[var(--tint-ink-mint)] hover:bg-tint-mint"
            : "bg-surface hover:bg-surface-3"
        }`}
      >
        {enabled ? "Enabled (Disable)" : "Enable"}
      </ErpButton>
    </div>
  );
}
