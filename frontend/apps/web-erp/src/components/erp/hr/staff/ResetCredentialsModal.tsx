"use client";

import type { HrEmployeeDto, ResetStaffCredentialsPayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpFormField, ErpInput, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";

interface ResetCredentialsModalProps {
  open: boolean;
  employee: HrEmployeeDto | null;
  isTa: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (employeeId: string, payload: ResetStaffCredentialsPayload) => Promise<void>;
}

export function ResetCredentialsModal({
  open,
  employee,
  isTa,
  submitting,
  onClose,
  onExited,
  onSubmit,
}: ResetCredentialsModalProps) {
  return (
    <ErpModal
      open={open && Boolean(employee)}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-md"
      ariaLabel="Reset Non-Email Staff Credentials"
    >
      {employee ? (
        <ResetCredentialsModalContent
          key={employee.id}
          employee={employee}
          isTa={isTa}
          submitting={submitting}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </ErpModal>
  );
}

function ResetCredentialsModalContent({
  employee,
  isTa,
  submitting,
  onClose,
  onSubmit,
}: Omit<ResetCredentialsModalProps, "open" | "onExited" | "employee"> & {
  employee: HrEmployeeDto;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [newPosPin, setNewPosPin] = useState("");
  const [actorPin, setActorPin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit(employee.id, {
      ...(newPassword.trim() ? { new_password: newPassword.trim() } : {}),
      ...(newPosPin.trim() ? { new_pos_pin: newPosPin.trim() } : {}),
      ...(isTa ? { online_pin: actorPin.trim() } : { bm_pos_pin: actorPin.trim() }),
    });
  }

  return (
    <ErpModalFrame
      eyebrow={employee.staff_id ?? employee.employee_code}
      title="Reset Non-Email Staff Credentials"
      subtitle={
        <>
          Target: <strong className="text-ink">{employee.full_name}</strong>. This revokes all
          active sessions and requires a credential change on next sign-in.
        </>
      }
      onClose={onClose}
      closeDisabled={submitting}
      scrollable={false}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
        <ErpFormField htmlFor="reset-cred-password" label="New Temporary Password (optional)">
          <ErpInput
            id="reset-cred-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 8 characters"
          />
        </ErpFormField>

        <ErpFormField htmlFor="reset-cred-pos-pin" label="New 6-Digit POS PIN (optional)">
          <ErpPinInput
            id="reset-cred-pos-pin"
            maxLength={6}
            value={newPosPin}
            onValueChange={setNewPosPin}
            placeholder="6 digits"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="reset-cred-actor-pin"
          label={isTa ? "Verify Tenant Admin Online PIN" : "Verify Branch Manager 6-Digit POS PIN"}
          required
        >
          <ErpPinInput
            id="reset-cred-actor-pin"
            required
            value={actorPin}
            onValueChange={setActorPin}
            placeholder={
              isTa ? "6–8 digit Tenant Admin Online PIN" : "6-digit Branch Manager POS PIN"
            }
          />
        </ErpFormField>

        <ErpModalFooter
          onCancel={onClose}
          submitting={submitting}
          submitDisabled={!newPassword.trim() && !newPosPin.trim()}
          submitTone="warning"
          submitLabel={submitting ? "Processing..." : "Reset & Revoke Sessions"}
        />
      </form>
    </ErpModalFrame>
  );
}
