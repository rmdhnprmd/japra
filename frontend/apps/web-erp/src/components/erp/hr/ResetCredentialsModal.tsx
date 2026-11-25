"use client";

import type { HrEmployeeDto, ResetStaffCredentialsPayload } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface ResetCredentialsModalProps {
  employee: HrEmployeeDto;
  isTa: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (employeeId: string, payload: ResetStaffCredentialsPayload) => Promise<void>;
}

export function ResetCredentialsModal({
  employee,
  isTa,
  submitting,
  onClose,
  onSubmit,
}: ResetCredentialsModalProps) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Reset Kredensial Staf Non-Email
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Tutup
          </button>
        </div>

        <p className="mt-3 text-xs text-muted">
          Target: <strong className="text-ink">{employee.full_name}</strong> ({employee.staff_id ?? employee.employee_code}). Semua sesi aktif staf akan dicabut dan staf wajib mengganti kredensial saat login berikutnya.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-medium text-ink">Password Sementara Baru (opsional)</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 karakter"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">PIN POS 6-Digit Baru (opsional)</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPosPin}
              onChange={(e) => setNewPosPin(e.target.value)}
              placeholder="6 digit angka"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">
              {isTa
                ? "Verifikasi PIN Online Tenant Admin *"
                : "Verifikasi PIN POS 6-Digit Branch Manager *"}
            </label>
            <input
              type="password"
              required
              inputMode="numeric"
              value={actorPin}
              onChange={(e) => setActorPin(e.target.value)}
              placeholder={isTa ? "6-8 digit PIN Online TA" : "6 digit PIN POS BM"}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (!newPassword.trim() && !newPosPin.trim())}
              className="rounded-lg bg-warning px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Memproses..." : "Reset & Cabut Sesi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
