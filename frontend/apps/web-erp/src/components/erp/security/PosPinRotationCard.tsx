"use client";

import { Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateProfilePosPin } from "@/lib/workspace/workspaceClient";

interface PosPinRotationCardProps {
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function PosPinRotationCard({
  onBeforeSubmit,
  onError,
  onSuccess,
}: PosPinRotationCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [posPinPassword, setPosPinPassword] = useState("");
  const [newPosPin, setNewPosPin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        updateProfilePosPin({
          current_password: posPinPassword,
          new_pos_pin: newPosPin,
        }),
      {
        errorFallback: "Failed to rotate POS PIN.",
        onError: (res) => onError(res.data, "Failed to rotate POS PIN."),
        onSuccess: async () => {
          setPosPinPassword("");
          setNewPosPin("");
          await onSuccess("Rotated 6-digit POS PIN and updated the verifier version.");
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={Smartphone}
        title="Rotate 6-Digit POS PIN"
        headerBorder={false}
        className="space-y-3"
      >
      <p className="text-xs text-muted">
        Use this PIN to pair cashier devices, authorize offline Branch Manager voids and discounts,
        and open cash drawers. Rotating the PIN updates the verifier version.
      </p>
      <ErpFormField
        htmlFor="security-pos-pin-password"
        label="Confirm Account Password"
        size="compact"
        labelTone="muted"
      >
        <ErpInput
          id="security-pos-pin-password"
          type="password"
          required
          value={posPinPassword}
          onChange={(e) => setPosPinPassword(e.target.value)}
        />
      </ErpFormField>
      <ErpFormField
        htmlFor="security-new-pos-pin"
        label="New 6-Digit POS PIN"
        size="compact"
        labelTone="muted"
      >
        <ErpPinInput
          id="security-new-pos-pin"
          required
          maxLength={6}
          value={newPosPin}
          onValueChange={setNewPosPin}
          placeholder="e.g. 482910"
        />
      </ErpFormField>
      <ErpButton
        type="submit"
        variant="secondary"
        disabled={isPending || newPosPin.length !== 6}
        className="min-h-9 font-semibold"
      >
        Rotate POS PIN
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
