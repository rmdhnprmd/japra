"use client";

import type { MoveMemberPreviewDto } from "@japra/api-contract";
import { ArrowRightLeft } from "lucide-react";
import { useState, useTransition } from "react";
import { executeMoveMember } from "@/lib/workspace/workspaceClient";
import type { ActiveBranchOption } from "./types";

interface MoveMemberPanelProps {
  preview: MoveMemberPreviewDto;
  branches: ActiveBranchOption[];
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onMoved: () => Promise<void> | void;
}

export function MoveMemberPanel({
  preview,
  branches,
  onClose,
  onBeforeSubmit,
  onError,
  onMoved,
}: MoveMemberPanelProps) {
  const [isPending, startTransition] = useTransition();
  const [destBranchId, setDestBranchId] = useState(
    () => branches.find((b) => b.id !== preview.member.origin_branch_id)?.id ?? "",
  );
  const [onlinePin, setOnlinePin] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();

    startTransition(async () => {
      const res = await executeMoveMember(preview.member.id, {
        destination_branch_id: destBranchId,
        online_pin: onlinePin,
      });

      if (!res.ok) {
        onError(res.data, "Mutasi cabang ditolak.");
        return;
      }

      await onMoved();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-accent/60 bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold text-ink">
          Mutasi Cabang: {preview.member.full_name}
        </h2>
        <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
          Batal
        </button>
      </div>

      {!preview.can_move ? (
        <div className="space-y-2 rounded-xl border border-danger-border bg-danger-soft p-4 text-xs text-danger-ink">
          <p className="font-semibold">Pre-Check Guard Memblokir Mutasi:</p>
          {preview.blockers.map((b, i) => (
            <p key={i}>
              <span className="font-mono font-semibold">{b.code}</span> — {b.message}
            </p>
          ))}
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs text-muted">
            <p>
              Cabang asal: <strong className="text-ink">{preview.member.origin_branch_name ?? "HQ"}</strong>
            </p>
            <p className="mt-1">
              Pengalihan draf/antrean tertunda ({preview.reassignment_preview.pending_submissions_count} item) →{" "}
              <span className="font-mono text-ink">{preview.reassignment_preview.reassigned_to}</span>. Sesi
              pengguna lama akan dicabut otomatis (`context_version++`).
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-muted">Cabang Tujuan</label>
              <select
                required
                value={destBranchId}
                onChange={(e) => setDestBranchId(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                <option value="">Pilih cabang tujuan...</option>
                {branches
                  .filter((b) => b.id !== preview.member.origin_branch_id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.unitName} &gt; {b.name} ({b.code})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-muted">Konfirmasi PIN Online Tenant Admin</label>
              <input
                type="password"
                required
                inputMode="numeric"
                maxLength={8}
                value={onlinePin}
                onChange={(e) => setOnlinePin(e.target.value.replace(/\D/g, ""))}
                placeholder="PIN 6-digit"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isPending || !destBranchId || onlinePin.length < 6}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            <ArrowRightLeft className="size-3.5" aria-hidden />
            <span>Eksekusi Mutasi Cabang</span>
          </button>
        </>
      )}
    </form>
  );
}
