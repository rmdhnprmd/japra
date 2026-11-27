"use client";

import type { HrEmployeeDto, ResetStaffCredentialsPayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";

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
    <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Reset Non-Email Staff Credentials
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Close
          </button>
        </div>

        <p className="mt-3 text-xs text-muted">
          Target: <strong className="text-ink">{employee.full_name}</strong> ({employee.staff_id ?? employee.employee_code}). This revokes all active sessions and requires a credential change on next sign-in.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-medium text-ink">New Temporary Password (optional)</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">New 6-Digit POS PIN (optional)</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPosPin}
              onChange={(e) => setNewPosPin(e.target.value)}
              placeholder="6 digits"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">
              {isTa
                ? "Verify Tenant Admin Online PIN *"
                : "Verify Branch Manager 6-Digit POS PIN *"}
            </label>
            <input
              type="password"
              required
              inputMode="numeric"
              value={actorPin}
              onChange={(e) => setActorPin(e.target.value)}
              placeholder={isTa ? "6–8 digit Tenant Admin Online PIN" : "6-digit Branch Manager POS PIN"}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (!newPassword.trim() && !newPosPin.trim())}
              className="rounded-lg bg-warning px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Processing..." : "Reset & Revoke Sessions"}
            </button>
          </div>
        </form>
      </div>
  );
}
