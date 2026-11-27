"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import { ShoppingBag, Trash2 } from "lucide-react";

interface CartHeaderProps {
  title?: string | null;
  totalItemsQty: number;
  hasItems: boolean;
  onClear: () => void;
}

export function CartHeader({ title, totalItemsQty, hasItems, onClear }: CartHeaderProps) {
  const m = usePosMessages();

  return (
    <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <ShoppingBag className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 leading-tight">
          <h2 className="truncate font-display text-sm font-bold text-ink">
            {title || m.pos.register.activeOrderTab}
          </h2>
          <p className="font-mono text-[11px] text-muted tabular-nums">
            {totalItemsQty} {totalItemsQty === 1 ? "item" : "item"}
          </p>
        </div>
      </div>

      {hasItems ? (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-danger-border hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="size-3" aria-hidden />
          <span>Hapus Semua</span>
        </button>
      ) : null}
    </div>
  );
}
