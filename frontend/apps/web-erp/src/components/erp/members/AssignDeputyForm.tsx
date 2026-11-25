"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { Users } from "lucide-react";
import { useState, type FormEvent } from "react";

interface AssignDeputyFormProps {
  eligibleDeputies: MemberSummaryDto[];
  isPending: boolean;
  onAssign: (payload: {
    deputy_user_id: string;
    starts_at: string;
    ends_at: string;
    grant_payroll_final: boolean;
    grant_bank_settlement: boolean;
    online_pin: string;
  }) => Promise<boolean>;
}

export function AssignDeputyForm({
  eligibleDeputies,
  isPending,
  onAssign,
}: AssignDeputyFormProps) {
  const [deputyUserId, setDeputyUserId] = useState("");
  const [deputyStartsAt, setDeputyStartsAt] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [deputyEndsAt, setDeputyEndsAt] = useState(() =>
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 16),
  );
  const [grantPayrollFinal, setGrantPayrollFinal] = useState(false);
  const [grantBankSettlement, setGrantBankSettlement] = useState(false);
  const [deputyPin, setDeputyPin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onAssign({
      deputy_user_id: deputyUserId,
      starts_at: new Date(deputyStartsAt).toISOString(),
      ends_at: new Date(deputyEndsAt).toISOString(),
      grant_payroll_final: grantPayrollFinal,
      grant_bank_settlement: grantBankSettlement,
      online_pin: deputyPin,
    });
    if (ok) {
      setDeputyPin("");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-2xl border border-line bg-surface p-5"
    >
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <Users className="size-4 text-accent" aria-hidden />
        <span>Tunjuk Deputy Approver Sementara (PRD 16 §2.3)</span>
      </h2>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Pilih Pejabat Cabang</label>
        <select
          required
          value={deputyUserId}
          onChange={(e) => setDeputyUserId(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Pilih anggota...</option>
          {eligibleDeputies.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name} — {m.branch?.name ?? "Cabang"} ({m.roles.map((r) => r.name).join(", ")})
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] text-muted">Mulai</label>
          <input
            type="datetime-local"
            required
            value={deputyStartsAt}
            onChange={(e) => setDeputyStartsAt(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted">Selesai</label>
          <input
            type="datetime-local"
            required
            value={deputyEndsAt}
            onChange={(e) => setDeputyEndsAt(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
      </div>
      <div className="space-y-2 rounded-xl border border-line bg-bg/60 p-3 text-xs">
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={grantPayrollFinal}
            onChange={(e) => setGrantPayrollFinal(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong className="text-ink">Grant access to Payroll Final Approval</strong> (terkunci
            bawaan; gaji Deputy &amp; eksekutif tetap tersembunyi).
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={grantBankSettlement}
            onChange={(e) => setGrantBankSettlement(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong className="text-ink">
              Grant Bank Settlement &amp; Payroll Disbursement Authority
            </strong>
            .
          </span>
        </label>
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Konfirmasi PIN Online TA</label>
        <input
          type="password"
          required
          inputMode="numeric"
          maxLength={8}
          value={deputyPin}
          onChange={(e) => setDeputyPin(e.target.value.replace(/\D/g, ""))}
          placeholder="PIN 6-digit"
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={isPending || !deputyUserId || deputyPin.length < 6}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        <span>Tetapkan Deputy Approver</span>
      </button>
    </form>
  );
}
