"use client";

import { PosAppShell } from "@/components/pos/PosAppShell";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { Play, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

export default function PosHeldBillsPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const router = useRouter();

  return (
    <PosAppShell>
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-lg font-semibold text-[var(--pos-ink)]">{m.pos.heldBills.title}</h1>

        {pos.heldBills.length === 0 ? (
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-8 text-center text-sm text-[var(--pos-muted)]">
            {m.pos.heldBills.empty}
          </div>
        ) : (
          <div className="space-y-3">
            {pos.heldBills.map((bill) => {
              const estTotal = bill.lines.reduce(
                (s, l) => s + Math.round(l.qty * l.unit_price - l.discount_amount),
                0,
              );
              return (
                <div
                  key={bill.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--pos-ink)]">{bill.label}</p>
                    <p className="font-mono text-xs text-[var(--pos-muted)] tabular-nums">
                      {bill.lines.length} item · Estimasi {formatIdr(Math.max(0, estTotal - bill.cart_discount_amount))} ·{" "}
                      {new Date(bill.updated_at).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void pos.discardHeldBill(bill.id)}
                      className="flex h-10 items-center gap-1.5 rounded-xl border border-red-500/40 px-3 text-xs font-medium text-red-300"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      <span>{m.pos.heldBills.delete}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await pos.resumeHeldBill(bill.id);
                        router.push("/pos/register");
                      }}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-[var(--pos-accent)] px-4 text-xs font-semibold text-[var(--pos-accent-ink)]"
                    >
                      <Play className="size-3.5" aria-hidden />
                      <span>{m.pos.heldBills.resume}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PosAppShell>
  );
}
