"use client";

import { PosButton, PosCard, PosInput, PosSelect } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";

interface CloseShiftBlindFormProps {
  busy: boolean;
  onCloseShift: (
    actualCash: number,
    varianceRes: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE",
    notes: string,
  ) => Promise<boolean>;
}

export function CloseShiftBlindForm({ busy, onCloseShift }: CloseShiftBlindFormProps) {
  const m = usePosMessages();
  const [actualCash, setActualCash] = useState("");
  const [varianceRes, setVarianceRes] = useState<"EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE">(
    "EXPENSE_OR_OVERAGE",
  );
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCloseShift(Number(actualCash || 0), varianceRes, notes.trim());
    if (ok) {
      setActualCash("");
      setNotes("");
    }
  }

  return (
    <PosCard padding="lg" className="border-[var(--warning-border)]">
      <div className="flex items-start gap-3 border-b border-line pb-3.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]">
          <LockKeyhole className="size-4" aria-hidden />
        </div>
        <div>
          <h2 className="font-display text-base font-semibold text-ink">
            {m.pos.shift.closeTitle}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{m.pos.shift.blindHint}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid gap-3.5 md:grid-cols-2">
          <PosInput
            label={m.pos.shift.actualCashLabel}
            required
            type="number"
            min={0}
            mono
            placeholder="0"
            value={actualCash}
            onChange={(e) => setActualCash(e.target.value)}
            className="text-base font-semibold"
          />

          <PosSelect
            label={m.pos.shift.varianceChoiceLabel}
            value={varianceRes}
            onChange={(e) =>
              setVarianceRes(e.target.value as "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE")
            }
          >
            <option value="EXPENSE_OR_OVERAGE">{m.pos.shift.varianceExpense}</option>
            <option value="STAFF_RECEIVABLE">{m.pos.shift.varianceStaffClaim}</option>
          </PosSelect>
        </div>

        <PosInput
          label="Catatan Penutupan Shift (Opsional)"
          placeholder="Catatan kondisi laci atau serah terima kasir berikutnya"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <PosButton type="submit" variant="warning" size="lg" loading={busy} className="w-full">
          {m.pos.shift.closeShiftBtn}
        </PosButton>
      </form>
    </PosCard>
  );
}
