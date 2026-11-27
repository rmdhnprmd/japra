"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import { Delete } from "lucide-react";

interface PinKeypadGridProps {
  disabled: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
}

const TOP_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function PinKeypadGrid({
  disabled,
  onDigit,
  onBackspace,
  onClear,
}: PinKeypadGridProps) {
  const m = usePosMessages();

  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Keypad PIN sentuh">
      {TOP_DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          onClick={() => onDigit(digit)}
          className="flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border border-line bg-surface-2 font-display text-lg font-bold text-ink transition hover:border-line-strong hover:bg-surface-3 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {digit}
        </button>
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={onClear}
        className="flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border border-line bg-surface text-xs font-semibold text-muted transition hover:border-line-strong hover:bg-surface-2 hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {m.pos.lockModal.clearKey}
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onDigit("0")}
        className="flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border border-line bg-surface-2 font-display text-lg font-bold text-ink transition hover:border-line-strong hover:bg-surface-3 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
      >
        0
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Hapus satu digit PIN"
        className="flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border border-line bg-surface text-muted transition hover:border-line-strong hover:bg-surface-2 hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Delete className="size-5" aria-hidden />
      </button>
    </div>
  );
}
