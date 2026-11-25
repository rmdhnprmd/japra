"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { CheckCircle2, Clock, RotateCcw, Send, ShieldAlert, X, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import {
  approveApprovalItem,
  rejectApprovalItem,
  requestChangesApprovalItem,
  resubmitApprovalItem,
} from "@/lib/workspace/workspaceClient";

interface ApprovalDetailDrawerProps {
  item: ApprovalItemDto;
  isTa: boolean;
  onClose: () => void;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onValidationError: (message: string) => void;
  onCompleted: (notice: string) => Promise<void> | void;
}

export function ApprovalDetailDrawer({
  item,
  isTa,
  onClose,
  onBeforeAction,
  onError,
  onValidationError,
  onCompleted,
}: ApprovalDetailDrawerProps) {
  const [isPending, startTransition] = useTransition();
  const [decisionNotes, setDecisionNotes] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [resubmitNotes, setResubmitNotes] = useState("");
  const [includeSettlement, setIncludeSettlement] = useState(false);
  const [settlementAccount, setSettlementAccount] = useState("");
  const [settlementDate, setSettlementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [settlementRef, setSettlementRef] = useState("");

  function handleApprove() {
    onBeforeAction();
    startTransition(async () => {
      const requiresOnlinePin = Boolean(item.requires_single_owner_override || item.is_period_reopen);
      const res = await approveApprovalItem(item.id, {
        version: item.version,
        decision_notes: decisionNotes.trim() || undefined,
        online_pin: requiresOnlinePin ? onlinePin.trim() : undefined,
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

      await onCompleted(
        res.data.escalated
          ? "Nominal melampaui Batas Manajer terbaru — dokumen otomatis dieskalasi ke Tenant Admin."
          : `Dokumen ${item.subject_reference ?? item.subject_type} berhasil disetujui.`,
      );
    });
  }

  function handleRejectOrChanges(mode: "REJECT" | "REQUEST_CHANGES") {
    onBeforeAction();
    if (!decisionNotes.trim()) {
      onValidationError("Tuliskan alasan/catatan terlebih dahulu sebelum menolak atau meminta revisi.");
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

  function handleResubmit() {
    onBeforeAction();
    startTransition(async () => {
      const res = await resubmitApprovalItem(item.id, {
        resubmit_notes: resubmitNotes.trim() || "Dokumen telah direvisi",
      });
      if (!res.ok) {
        onError(res.data, "Gagal mengajukan ulang dokumen.");
        return;
      }
      const nextItem = res.data.item;
      await onCompleted(
        nextItem?.rule_code === "APPROVAL_RESUBMIT_LIMIT_ESCALATED"
          ? "Pengajuan ulang ke-2 otomatis dieskalasi ke Tenant Admin (APPROVAL_RESUBMIT_LIMIT_ESCALATED)."
          : "Dokumen berhasil diajukan ulang ke antrean persetujuan.",
      );
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-accent">
              {item.subject_type} · Tier {item.tier_level} · v{item.version}
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink">
              {item.subject_reference ?? item.id.slice(0, 8)}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{item.subject_summary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Tutup panel"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
            <div>
              <p className="text-[10.5px] text-muted">Nominal</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink">{formatIdr(item.amount)}</p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted">Cabang / Pembuat</p>
              <p className="mt-0.5 font-medium text-ink">
                {item.branch_name} · {item.maker_name}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted">Umur Kumulatif</p>
              <p className="mt-0.5 font-mono text-ink">{item.cumulative_age_hours} jam</p>
            </div>
            <div>
              <p className="text-[10.5px] text-muted">Status &amp; Rule</p>
              <p className="mt-0.5 font-mono text-ink">
                {item.status} {item.rule_code ? `(${item.rule_code})` : ""}
              </p>
            </div>
          </div>

          {item.is_maker && !item.requires_single_owner_override ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-tint-peach p-3 text-[11.5px] text-[var(--tint-ink-peach)]">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Anda pembuat dokumen ini sehingga tombol Approve dinonaktifkan otomatis (Anti-Self-Approval SoD).
              </span>
            </div>
          ) : null}

          {item.status === "PENDING" || item.status === "ESCALATED" ? (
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

              {item.requires_single_owner_override || item.is_period_reopen ? (
                <div>
                  <label className="block text-[11.5px] font-semibold text-ink">
                    {item.is_period_reopen
                      ? "PIN Online Tenant Admin (Buka Periode 48 Jam)"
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
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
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
          ) : null}

          {item.can_resubmit ? (
            <div className="space-y-2.5 rounded-xl border border-accent/40 bg-surface-2 p-4">
              <p className="font-semibold text-ink">
                Ajukan Ulang Dokumen (Resubmit ke-{item.resubmit_count + 1})
              </p>
              {item.resubmit_count >= 1 ? (
                <p className="text-[11px] text-warning">
                  Perhatian: Pengajuan ulang ke-2 akan otomatis dieskalasikan ke Tenant Admin
                  (APPROVAL_RESUBMIT_LIMIT_ESCALATED).
                </p>
              ) : null}
              <input
                type="text"
                value={resubmitNotes}
                onChange={(e) => setResubmitNotes(e.target.value)}
                placeholder="Ringkasan perbaikan dokumen..."
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={handleResubmit}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white"
              >
                <Send className="size-3.5" aria-hidden />
                <span>Resubmit Sekarang</span>
              </button>
            </div>
          ) : null}

          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
              <Clock className="size-3.5" aria-hidden />
              <span>Vertical Audit Timeline</span>
            </h3>
            <ol className="space-y-2 border-l-2 border-line pl-3.5">
              {item.timeline.map((step, idx) => (
                <li key={idx} className="rounded-lg border border-line bg-surface-2 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-ink">{step.action}</span>
                    <span className="font-mono text-[10px] text-muted">{formatDateTimeId(step.at)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {step.actor_name} ({step.role})
                  </p>
                  {step.notes ? <p className="mt-1 text-[11.5px] text-ink">{step.notes}</p> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
