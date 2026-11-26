"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useState, type TransitionStartFunction } from "react";
import {
  approveApprovalItem,
  rejectApprovalItem,
  requestChangesApprovalItem,
} from "@/lib/workspace/workspaceClient";

interface ApprovalDecisionFormProps {
  item: ApprovalItemDto;
  isTa: boolean;
  isPending: boolean;
  startTransition: TransitionStartFunction;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string, devAuditorToken?: string | null) => Promise<void> | void;
}

export function ApprovalDecisionForm({
  item,
  isTa,
  isPending,
  startTransition,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDecisionFormProps) {
  const [decisionNotes, setDecisionNotes] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [includeSettlement, setIncludeSettlement] = useState(false);
  const [settlementAccount, setSettlementAccount] = useState("");
  const [settlementDate, setSettlementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [settlementRef, setSettlementRef] = useState("");

  const requiresSoloPayrollPin = Boolean(
    item.is_payroll_final && item.payroll_sub_batch === "OWNER" && isTa,
  );

  function handleApprove() {
    onBeforeAction();
    startTransition(async () => {
      const requiresOnlinePin = Boolean(
        item.requires_single_owner_override || item.is_period_reopen || requiresSoloPayrollPin,
      );
      const res = await approveApprovalItem(item.id, {
        version: item.version,
        decision_notes: decisionNotes.trim() || undefined,
        online_pin: requiresOnlinePin ? onlinePin.trim() || undefined : undefined,
        override_reason: item.requires_single_owner_override ? decisionNotes.trim() : undefined,
        settlement: includeSettlement
          ? {
              cash_bank_account_name: settlementAccount.trim(),
              payment_date: settlementDate,
              transfer_reference: settlementRef.trim(),
            }
          : undefined,
      });
      if (!res.ok) {
        onError(res.data, "Gagal menyetujui dokumen.");
        return;
      }

      const devAuditorToken = res.data.item?.auditor_oversight?.dev_auditor_token ?? null;
      await onCompleted(
        res.data.escalated
          ? "Nominal melampaui Batas Manajer terbaru — dokumen otomatis dieskalasi ke Tenant Admin."
          : `Dokumen ${item.subject_reference ?? item.subject_type} berhasil disetujui.`,
        devAuditorToken,
      );
    });
  }

  function handleRejectOrChanges(mode: "REJECT" | "REQUEST_CHANGES") {
    onBeforeAction();
    if (!decisionNotes.trim()) {
      onValidationError(
        "Tuliskan alasan/catatan terlebih dahulu sebelum menolak atau meminta revisi.",
      );
      return;
    }
    startTransition(async () => {
      const res =
        mode === "REJECT"
          ? await rejectApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            })
          : await requestChangesApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            });

      if (!res.ok) {
        onError(res.data, "Gagal memproses keputusan.");
        return;
      }

      await onCompleted(
        mode === "REJECT"
          ? `Dokumen ${item.subject_reference ?? item.subject_type} ditolak.`
          : "Permintaan revisi dikirim ke pembuat dokumen.",
      );
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <label className="block text-[11.5px] font-semibold text-ink">
        Catatan Keputusan {item.requires_single_owner_override ? "(Wajib min. 10 karakter)" : ""}
      </label>
      <textarea
        rows={2}
        value={decisionNotes}
        onChange={(e) => setDecisionNotes(e.target.value)}
        placeholder="Tuliskan catatan persetujuan, alasan penolakan, atau instruksi revisi..."
        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
      />

      {item.requires_single_owner_override || item.is_period_reopen || requiresSoloPayrollPin ? (
        <div>
          <label className="block text-[11.5px] font-semibold text-ink">
            {item.is_period_reopen
              ? "PIN Online Tenant Admin (Buka Periode 48 Jam)"
              : requiresSoloPayrollPin
                ? "PIN Online Tenant Admin (Owner Payroll — wajib untuk profil Light)"
                : "PIN Online Tenant Admin (Single-Owner Override)"}
          </label>
          <input
            type="password"
            inputMode="numeric"
            value={onlinePin}
            onChange={(e) => setOnlinePin(e.target.value)}
            placeholder="6-8 digit PIN Online TA"
            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
      ) : null}

      {item.auditor_oversight?.requires_auditor_oversight ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-[11.5px] text-ink">
          <p className="font-semibold">Menunggu Tanda Tangan Auditor Eksternal (256-bit One-Time Link)</p>
          <p className="mt-0.5 text-muted">
            Sub-batch Owner Payroll dalam mode Solo-Admin Strict tidak bisa dicairkan sebelum Auditor menyetujui melalui tautan khusus 24 jam.
          </p>
        </div>
      ) : null}

      {isTa ? (
        <div className="space-y-2 border-t border-line pt-2">
          <label className="flex items-center gap-2 text-[11.5px] font-medium text-ink">
            <input
              type="checkbox"
              checked={includeSettlement}
              onChange={(e) => setIncludeSettlement(e.target.checked)}
            />
            <span>Sertakan Sub-Form Pencairan Kas/Bank (Executive Emergency Settlement)</span>
          </label>
          {includeSettlement ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={settlementAccount}
                onChange={(e) => setSettlementAccount(e.target.value)}
                placeholder="Akun Kas/Bank Cabang"
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="date"
                value={settlementDate}
                onChange={(e) => setSettlementDate(e.target.value)}
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="text"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
                placeholder="Nomor Referensi Transfer Bank"
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink sm:col-span-2"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={isPending || !item.can_approve}
          onClick={handleApprove}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-40"
        >
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>
            {item.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
          </span>
        </button>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleRejectOrChanges("REQUEST_CHANGES")}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-warning/40 bg-tint-peach px-3 text-xs font-semibold text-[var(--tint-ink-peach)]"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          <span>Request Changes</span>
        </button>

        <button
          type="button"
          disabled={isPending}
          onClick={() => handleRejectOrChanges("REJECT")}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger/40 bg-tint-rose px-3 text-xs font-semibold text-[var(--tint-ink-rose)]"
        >
          <XCircle className="size-3.5" aria-hidden />
          <span>Reject</span>
        </button>
      </div>
    </div>
  );
}
