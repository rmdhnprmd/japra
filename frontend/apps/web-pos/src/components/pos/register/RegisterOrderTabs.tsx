"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import type { HeldBillRecord } from "@/lib/pos/indexedDb";
import { Plus, X } from "lucide-react";

interface RegisterOrderTabsProps {
  activeLabel: string;
  activeQty: number;
  heldBills: HeldBillRecord[];
  onSwitchTab: (billId: string) => void;
  onDiscardTab: (billId: string) => void;
  onCloseActiveTab?: () => void;
  onStartNewTab: () => void;
}

export function RegisterOrderTabs({
  activeLabel,
  activeQty,
  heldBills,
  onSwitchTab,
  onDiscardTab,
  onCloseActiveTab,
  onStartNewTab,
}: RegisterOrderTabsProps) {
  const m = usePosMessages();
  const canCloseActive = Boolean(onCloseActiveTab && (activeQty > 0 || heldBills.length > 0));

  return (
    <div aria-label="Tab pesanan kasir" className="flex items-end justify-between gap-2">
      <div className="no-scrollbar relative z-10 -mb-px flex min-w-0 flex-1 items-end gap-1.5 overflow-x-auto">
        <div className="inline-flex shrink-0 items-center gap-2 rounded-t-[var(--r-card)] border border-b-0 border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink">
          <span className="max-w-[160px] truncate">{activeLabel}</span>
          {activeQty > 0 ? (
            <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-muted tabular-nums">
              {activeQty}
            </span>
          ) : null}
          {canCloseActive ? (
            <button
              type="button"
              onClick={onCloseActiveTab}
              aria-label={`Tutup tab ${activeLabel}`}
              title={`Tutup tab ${activeLabel}`}
              className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-danger-soft hover:text-danger"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {heldBills.map((bill) => {
          const itemCount = bill.lines.reduce((sum, l) => sum + l.qty, 0);
          return (
            <div
              key={bill.id}
              className="mb-px inline-flex shrink-0 items-center gap-1 rounded-t-[var(--r-card)] border border-b-0 border-transparent bg-accent-soft pl-3.5 pr-2 py-2 text-xs font-medium text-ink transition hover:border-accent-border/50"
            >
              <button
                type="button"
                onClick={() => onSwitchTab(bill.id)}
                className="flex cursor-pointer items-center gap-1.5 pr-1"
              >
                <span className="max-w-[130px] truncate">{bill.label}</span>
                {itemCount > 0 ? (
                  <span className="rounded-full bg-surface/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-muted tabular-nums">
                    {itemCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => onDiscardTab(bill.id)}
                aria-label={`Hapus tab ${bill.label}`}
                title={`Hapus tab ${bill.label}`}
                className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-ink/70 transition hover:bg-danger-soft hover:text-danger"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onStartNewTab}
        title={m.pos.register.newOrderBtn}
        aria-label={m.pos.register.newOrderBtn}
        className="mb-1.5 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-2xs transition hover:border-accent-border hover:bg-accent-soft hover:text-accent-text active:scale-[0.98]"
      >
        <Plus className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">{m.pos.register.newOrderBtn.replace(/^\+\s*/, "")}</span>
      </button>
    </div>
  );
}
