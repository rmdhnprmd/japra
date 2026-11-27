"use client";

import { PosAlert, PosButton, PosInput, PosSelect } from "@/components/pos/ui";
import { UserCheck, WifiOff } from "lucide-react";
import type { OfflineCashierSwitchState } from "./useOfflineCashierSwitch";

interface PosOfflineSwitchPanelProps {
  state: OfflineCashierSwitchState;
}

export function PosOfflineSwitchPanel({ state }: PosOfflineSwitchPanelProps) {
  return (
    <div className="mt-5 space-y-3 rounded-xl border border-[var(--warning-border)] bg-tint-peach/40 p-4">
      <div className="flex items-start gap-2.5">
        <WifiOff className="mt-0.5 size-4 shrink-0 text-[var(--tint-ink-peach)]" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-ink">Ganti Kasir Offline ({state.branchName})</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Perangkat sedang offline. Verifikasi PIN POS 6-digit lokal tanpa internet.
          </p>
        </div>
      </div>

      {state.error ? <PosAlert tone="danger">{state.error}</PosAlert> : null}

      <form onSubmit={state.submit} className="space-y-3">
        <PosSelect
          label="Pilih Staf / Kasir Cabang"
          value={state.effectiveTargetId}
          onChange={(e) => state.selectTarget(e.target.value)}
        >
          {state.candidates.map((c) => (
            <option key={c.user_id} value={c.user_id}>
              {c.full_name}
              {c.staff_id ? ` (${c.staff_id})` : ""}
              {c.user_id === state.actorId ? " · Aktif" : ""}
            </option>
          ))}
        </PosSelect>

        <PosInput
          label="PIN POS (6 digit)"
          type="password"
          numericOnly
          maxLength={6}
          required
          mono
          autoComplete="one-time-code"
          placeholder="••••••"
          value={state.pin}
          onChange={(e) => state.setPin(e.target.value)}
          className="min-h-11 text-center text-base tracking-[0.35em]"
        />

        <div className="flex gap-2">
          <PosButton
            type="button"
            variant="secondary"
            size="md"
            onClick={state.backToRegister}
            className="flex-1"
          >
            Kembali ke Kasir
          </PosButton>
          <PosButton
            type="submit"
            variant="primary"
            size="md"
            loading={state.busy}
            disabled={!state.canSubmit}
            leftIcon={<UserCheck className="size-4" aria-hidden />}
            className="flex-1"
          >
            Masuk Offline
          </PosButton>
        </div>
      </form>
    </div>
  );
}
