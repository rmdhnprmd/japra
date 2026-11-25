"use client";

import type { DeputyAssignmentListItemDto, MemberSummaryDto } from "@japra/api-contract";
import { Users } from "lucide-react";
import { useState, useTransition } from "react";
import { createDeputyAssignment, revokeDeputyAssignment } from "@/lib/workspace/workspaceClient";

interface DeputyManagementTabProps {
  members: MemberSummaryDto[];
  deputies: DeputyAssignmentListItemDto[];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function DeputyManagementTab({
  members,
  deputies,
  onBeforeAction,
  onError,
  onSuccess,
}: DeputyManagementTabProps) {
  const [isPending, startTransition] = useTransition();
  const [deputyUserId, setDeputyUserId] = useState("");
  const [deputyStartsAt, setDeputyStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [deputyEndsAt, setDeputyEndsAt] = useState(() =>
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 16),
  );
  const [grantPayrollFinal, setGrantPayrollFinal] = useState(false);
  const [grantBankSettlement, setGrantBankSettlement] = useState(false);
  const [deputyPin, setDeputyPin] = useState("");

  const eligibleDeputies = members.filter(
    (m) =>
      m.status === "ACTIVE" &&
      !m.roles.some((r) => r.code === "TENANT_ADMIN" || r.code === "CO_ADMIN") &&
      !(m.roles.length === 1 && m.roles[0].code === "CASHIER"),
  );

  function handleCreateDeputy(e: React.FormEvent) {
    e.preventDefault();
    onBeforeAction();
    startTransition(async () => {
      const res = await createDeputyAssignment({
        deputy_user_id: deputyUserId,
        starts_at: new Date(deputyStartsAt).toISOString(),
        ends_at: new Date(deputyEndsAt).toISOString(),
        grant_payroll_final: grantPayrollFinal,
        grant_bank_settlement: grantBankSettlement,
        online_pin: deputyPin,
      });
      if (!res.ok) {
        onError(res.data, "Gagal menunjuk Deputy Approver.");
        return;
      }
      setDeputyPin("");
      await onSuccess("Deputy Approver berhasil ditunjuk.");
    });
  }

  function handleRevokeDeputy(deputyId: string) {
    onBeforeAction();
    startTransition(async () => {
      const res = await revokeDeputyAssignment(deputyId);
      if (!res.ok) {
        onError(res.data, "Gagal mencabut delegasi Deputy.");
        return;
      }
      await onSuccess("Delegasi Deputy Approver dicabut.");
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={handleCreateDeputy} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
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
              <strong className="text-ink">Grant access to Payroll Final Approval</strong> (terkunci bawaan; gaji
              Deputy &amp; eksekutif tetap tersembunyi).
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
              <strong className="text-ink">Grant Bank Settlement &amp; Payroll Disbursement Authority</strong>.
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

      <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-display text-sm font-semibold text-ink">Riwayat &amp; Delegasi Aktif</h2>
        {deputies.length === 0 ? (
          <p className="text-xs text-muted">Belum ada penunjukan Deputy Approver.</p>
        ) : (
          deputies.map((d) => (
            <div
              key={d.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/60 p-3.5 text-xs"
            >
              <div>
                <p className="font-semibold text-ink">{d.deputy?.full_name ?? "Anggota"}</p>
                <p className="font-mono text-[10.5px] text-muted">
                  Status: {d.status} · Payroll Final: {d.grant_payroll_final ? "Ya" : "Terkunci"} · Bank:{" "}
                  {d.grant_bank_settlement ? "Ya" : "Terkunci"}
                </p>
              </div>
              {d.status === "ACTIVE" || d.status === "SCHEDULED" ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRevokeDeputy(d.id)}
                  className="rounded-lg border border-danger-border bg-danger-soft px-2.5 py-1 text-[11px] font-medium text-danger-ink"
                >
                  Cabut
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
