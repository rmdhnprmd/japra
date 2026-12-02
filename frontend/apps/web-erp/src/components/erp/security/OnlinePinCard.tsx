"use client";

import { AlertTriangle, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { updateProfileOnlinePin } from "@/lib/workspace/workspaceClient";

interface OnlinePinCardProps {
  isPinCoolingActive: boolean;
  pinCoolingEndsAt: string | null | undefined;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function OnlinePinCard({
  isPinCoolingActive,
  pinCoolingEndsAt,
  onBeforeSubmit,
  onError,
  onSuccess,
}: OnlinePinCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [pinMode, setPinMode] = useState<"change" | "reset">("change");
  const [currentOnlinePin, setCurrentOnlinePin] = useState("");
  const [onlinePinPassword, setOnlinePinPassword] = useState("");
  const [newOnlinePin, setNewOnlinePin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        updateProfileOnlinePin({
          mode: pinMode,
          current_pin: pinMode === "change" ? currentOnlinePin : undefined,
          current_password: pinMode === "reset" ? onlinePinPassword : undefined,
          new_online_pin: newOnlinePin,
        }),
      {
        errorFallback: "Failed to update Tenant Admin Online PIN.",
        onError: (res) => onError(res.data, "Failed to update Tenant Admin Online PIN."),
        onSuccess: async () => {
          setCurrentOnlinePin("");
          setOnlinePinPassword("");
          setNewOnlinePin("");
          await onSuccess(
            pinMode === "reset"
              ? "Reset Tenant Admin Online PIN. The 24-hour high-risk cooling period is now active."
              : "Updated Tenant Admin Online PIN.",
          );
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={KeyRound}
        iconClassName="text-warning"
        title="Tenant Admin Online PIN (6–8 Digits)"
        headerBorder={false}
        className="space-y-3"
      >

      {isPinCoolingActive ? (
        <ErpCallout
          tone="warning"
          className="p-3"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          <span>
            24-Hour High-Risk Cooling Period active until {formatDateTimeId(pinCoolingEndsAt)}.
          </span>
        </ErpCallout>
      ) : null}

      <InlineButtonTabBar<"change" | "reset">
        ariaLabel="Online PIN update mode"
        activeKey={pinMode}
        onChange={setPinMode}
        items={[
          { key: "change", label: "Change (No Cooling)" },
          { key: "reset", label: "Reset PIN (24h Cooling)" },
        ]}
      />

      {pinMode === "change" ? (
        <ErpFormField
          htmlFor="security-cur-online-pin"
          label="Current Online PIN"
          size="compact"
          labelTone="muted"
        >
          <ErpPinInput
            id="security-cur-online-pin"
            required
            value={currentOnlinePin}
            onValueChange={setCurrentOnlinePin}
          />
        </ErpFormField>
      ) : (
        <ErpFormField
          htmlFor="security-reset-pin-password"
          label="Account Password (triggers 24-hour cooling period & Auditor Email alert)"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="security-reset-pin-password"
            type="password"
            required
            value={onlinePinPassword}
            onChange={(e) => setOnlinePinPassword(e.target.value)}
          />
        </ErpFormField>
      )}

      <ErpFormField
        htmlFor="security-new-online-pin"
        label="New Online PIN (6–8 digits)"
        size="compact"
        labelTone="muted"
      >
        <ErpPinInput
          id="security-new-online-pin"
          required
          value={newOnlinePin}
          onValueChange={setNewOnlinePin}
          placeholder="e.g. 739154"
        />
      </ErpFormField>

      <ErpButton
        type="submit"
        variant="cta"
        disabled={isPending || newOnlinePin.length < 6}
        className="min-h-9"
      >
        {pinMode === "reset" ? "Reset PIN & Start 24h Cooling" : "Save New Online PIN"}
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
