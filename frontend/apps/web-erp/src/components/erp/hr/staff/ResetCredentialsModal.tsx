"use client";

import type { HrEmployeeDto, ResetStaffCredentialsPayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpFormField, ErpInput, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";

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
    <ResetCredentialsModalContent
      key={employee?.id ?? "empty"}
      open={open && Boolean(employee)}
      employee={employee}
      isTa={isTa}
      submitting={submitting}
      onClose={onClose}
      onExited={onExited}
      onSubmit={onSubmit}
    />
  );
}

function ResetCredentialsModalContent({
  open,
  employee,
  isTa,
  submitting,
  onClose,
  onExited,
  onSubmit,
}: ResetCredentialsModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [newPosPin, setNewPosPin] = useState("");
  const [actorPin, setActorPin] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!employee) return;
    await onSubmit(employee.id, {
      ...(newPassword.trim() ? { new_password: newPassword.trim() } : {}),
      ...(newPosPin.trim() ? { new_pos_pin: newPosPin.trim() } : {}),
      ...(isTa ? { online_pin: actorPin.trim() } : { bm_pos_pin: actorPin.trim() }),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="reset-staff-credentials-modal-title"
      title="Reset Non-Email Staff Credentials"
      titleBadge={
        employee ? <ErpCodeBadge code={employee.staff_id ?? employee.employee_code} /> : undefined
      }
      subtitle={
        employee ? (
          <>
            Target: <strong className="text-ink">{employee.full_name}</strong>. This revokes all
            active sessions and requires a credential change on next sign-in.
          </>
        ) : undefined
      }
      closeDisabled={submitting}
      panelClassName="w-full max-w-md"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!newPassword.trim() && !newPosPin.trim()}
      submitVariant="warning"
      submitLabel={submitting ? "Processing..." : "Reset & Revoke Sessions"}
    >
      <div className="space-y-3 text-xs">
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
      </div>
    </ErpSheetModal>
  );
}
