"use client";

import { PosButton, PosCard, PosInput, PosSelect } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useState, type FormEvent } from "react";

interface CashMovementFormProps {
  busy: boolean;
  onSubmitMovement: (
    moveType: "CASH_IN" | "CASH_OUT",
    amount: number,
    notes: string,
  ) => Promise<boolean>;
}

export function CashMovementForm({ busy, onSubmitMovement }: CashMovementFormProps) {
  const m = usePosMessages();
  const [moveType, setMoveType] = useState<"CASH_IN" | "CASH_OUT">("CASH_IN");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onSubmitMovement(moveType, Number(amount || 0), notes.trim());
    if (ok) {
      setAmount("");
      setNotes("");
    }
  }

  return (
    <PosCard padding="md" className="space-y-4">
      <div>
        <h2 className="font-display text-sm font-semibold text-ink">Mutasi Kas Laci Operasional</h2>
        <p className="mt-0.5 text-xs text-muted">
          Catat penambahan uang receh atau pengeluaran kas kecil operasional cabang.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-[160px_180px_1fr_auto] md:items-end">
        <PosSelect
          label="Jenis Mutasi"
          value={moveType}
          onChange={(e) => setMoveType(e.target.value as "CASH_IN" | "CASH_OUT")}
        >
          <option value="CASH_IN">{m.pos.shift.cashIn}</option>
          <option value="CASH_OUT">{m.pos.shift.cashOut}</option>
        </PosSelect>

        <PosInput
          label="Nominal (Rp)"
          required
          type="number"
          min={1}
          mono
          placeholder="50000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />

        <PosInput
          label="Keterangan"
          required
          placeholder="Contoh: Tambah uang receh kembalian"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <PosButton
          type="submit"
          variant="secondary"
          size="md"
          loading={busy}
          leftIcon={
            moveType === "CASH_IN" ? (
              <ArrowDownLeft className="size-4 text-positive" aria-hidden />
            ) : (
              <ArrowUpRight className="size-4 text-warning" aria-hidden />
            )
          }
        >
          Catat Mutasi
        </PosButton>
      </form>
    </PosCard>
  );
}
