"use client";

import { Minus, Plus } from "lucide-react";

interface CartQtyStepperProps {
  qty: number;
  productName: string;
  onDecrement: () => void;
  onIncrement: () => void;
}

export function CartQtyStepper({
  qty,
  productName,
  onDecrement,
  onIncrement,
}: CartQtyStepperProps) {
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 p-0.5">
      <button
        type="button"
        onClick={onDecrement}
        aria-label={`Kurangi jumlah ${productName}`}
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-surface text-ink transition hover:bg-surface-3"
      >
        <Minus className="size-3.5" aria-hidden />
      </button>
      <span className="min-w-[22px] text-center font-mono text-xs font-bold text-ink tabular-nums">
        {qty}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        aria-label={`Tambah jumlah ${productName}`}
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-contrast text-contrast-ink transition hover:bg-contrast-hover"
      >
        <Plus className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
