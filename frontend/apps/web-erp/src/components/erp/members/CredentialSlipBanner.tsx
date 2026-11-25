"use client";

import type { MemberCredentialSlipDto } from "@japra/api-contract";
import { Printer } from "lucide-react";

interface CredentialSlipBannerProps {
  slip: MemberCredentialSlipDto;
  onDismiss: () => void;
}

export function CredentialSlipBanner({ slip, onDismiss }: CredentialSlipBannerProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-positive/40 bg-tint-mint/50 p-5 text-xs">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
          <Printer className="size-4 text-positive" aria-hidden />
          <span>Credential Slip (Ditampilkan Sekali — Cetak / Simpan Sekarang)</span>
        </h2>
        <button type="button" onClick={onDismiss} className="text-muted hover:text-ink">
          Tutup
        </button>
      </div>
      <dl className="grid gap-2 rounded-xl border border-line bg-bg/80 p-3.5 font-mono text-[11.5px] sm:grid-cols-2">
        <div>
          <dt className="text-muted">Workspace Slug</dt>
          <dd className="font-semibold text-ink">{slip.tenant_slug}</dd>
        </div>
        <div>
          <dt className="text-muted">Cabang</dt>
          <dd className="text-ink">{slip.branch_name ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Staff ID / Username</dt>
          <dd className="font-semibold text-accent">{slip.staff_id}</dd>
        </div>
        <div>
          <dt className="text-muted">Password Awal</dt>
          <dd className="font-semibold text-ink">{slip.initial_password}</dd>
        </div>
        {slip.initial_pos_pin ? (
          <div>
            <dt className="text-muted">POS PIN 6-Digit</dt>
            <dd className="font-semibold text-positive">{slip.initial_pos_pin}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
