"use client";

import { cn } from "@japra/ui";

export type PosLoginMode = "staff" | "email";

const LOGIN_MODE_TABS: ReadonlyArray<{ id: PosLoginMode; label: string }> = [
  { id: "staff", label: "Staff ID Kasir" },
  { id: "email", label: "Email Manajer / Admin" },
];

interface PosLoginModeTabsProps {
  mode: PosLoginMode;
  disabled?: boolean;
  onSelectMode: (mode: PosLoginMode) => void;
}

/** Segmented mode switch between Cashier Staff ID login and Manager/Admin email login. */
export function PosLoginModeTabs({ mode, disabled = false, onSelectMode }: PosLoginModeTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Mode masuk POS"
      className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1 text-xs"
    >
      {LOGIN_MODE_TABS.map((tab) => {
        const selected = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            disabled={disabled}
            aria-selected={selected}
            onClick={() => onSelectMode(tab.id)}
            className={cn(
              "min-h-10 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
              selected ? "bg-accent text-accent-ink shadow-xs" : "text-muted hover:text-ink",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
