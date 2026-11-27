"use client";

import { PosButton, PosCard, PosInput } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { Store } from "lucide-react";
import { useState, type FormEvent } from "react";

interface OpenShiftFormProps {
  canCoverShift: boolean;
  disabled: boolean;
  busy: boolean;
  onOpenShift: (openingFloat: number, isCoverShift: boolean, coverReason: string) => Promise<void>;
}

export function OpenShiftForm({
  canCoverShift,
  disabled,
  busy,
  onOpenShift,
}: OpenShiftFormProps) {
  const m = usePosMessages();
  const [openingFloat, setOpeningFloat] = useState("200000");
  const [isCoverShift, setIsCoverShift] = useState(false);
  const [coverReason, setCoverReason] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onOpenShift(Number(openingFloat || 0), isCoverShift, coverReason.trim());
  }

  return (
    <PosCard padding="lg">
      <div className="flex items-start gap-3 border-b border-line pb-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
          <Store className="size-5" aria-hidden />
        </div>
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Mulai Shift Kasir Baru</h2>
          <p className="mt-0.5 text-xs text-muted">
            Hitung uang kembalian awal di laci kas sebelum menerima transaksi pertama.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <PosInput
          label={m.pos.shift.openingFloat}
          required
          type="number"
          min={0}
          mono
          value={openingFloat}
          onChange={(e) => setOpeningFloat(e.target.value)}
          hint="Masukkan nominal Rupiah bulat tanpa desimal."
          className="text-base font-semibold"
        />

        {canCoverShift ? (
          <div className="space-y-3 rounded-xl border border-line bg-bg p-3.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={isCoverShift}
                onChange={(e) => setIsCoverShift(e.target.checked)}
                className="size-4 rounded accent-[var(--accent)]"
              />
              <span>{m.pos.shift.coverShiftToggle}</span>
            </label>

            {isCoverShift ? (
              <PosInput
                label="Alasan Cover Shift"
                required
                placeholder={m.pos.shift.coverShiftReason}
                value={coverReason}
                onChange={(e) => setCoverReason(e.target.value)}
              />
            ) : null}
          </div>
        ) : null}

        <PosButton
          type="submit"
          variant="primary"
          size="lg"
          loading={busy}
          disabled={disabled}
          className="w-full"
        >
          {m.pos.shift.openShiftBtn}
        </PosButton>
      </form>
    </PosCard>
  );
}
