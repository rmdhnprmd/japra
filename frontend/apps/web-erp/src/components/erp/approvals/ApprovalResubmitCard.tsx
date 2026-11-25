"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Send } from "lucide-react";
import { useState, type TransitionStartFunction } from "react";
import { resubmitApprovalItem } from "@/lib/workspace/workspaceClient";

interface ApprovalResubmitCardProps {
  item: ApprovalItemDto;
  isPending: boolean;
  startTransition: TransitionStartFunction;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCompleted: (notice: string) => Promise<void> | void;
}

export function ApprovalResubmitCard({
  item,
  isPending,
  startTransition,
  onBeforeAction,
  onError,
  onCompleted,
}: ApprovalResubmitCardProps) {
  const [resubmitNotes, setResubmitNotes] = useState("");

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
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink"
      >
        <Send className="size-3.5" aria-hidden />
        <span>Resubmit Sekarang</span>
      </button>
    </div>
  );
}
