"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type SelectableChipVariant = "pill" | "tile";

const CHIP_VARIANT_CLASSES: Record<
  SelectableChipVariant,
  { base: string; selected: string; unselected: string }
> = {
  pill: {
    base: "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
    selected: "border-accent bg-accent-soft text-ink",
    unselected: "border-line bg-bg text-muted hover:border-line-strong hover:text-ink",
  },
  tile: {
    base: "flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition",
    selected: "border-accent bg-accent/10 text-ink",
    unselected: "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
  },
};

export interface ErpSelectableChipProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> {
  selected: boolean;
  variant?: SelectableChipVariant;
  children: ReactNode;
}

/**
 * Toggleable choice button used for multi-select pills and preset icon tiles.
 */
export function ErpSelectableChip({
  selected,
  variant = "pill",
  type = "button",
  className,
  children,
  ...props
}: ErpSelectableChipProps) {
  const styles = CHIP_VARIANT_CLASSES[variant];
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        styles.base,
        selected ? styles.selected : styles.unselected,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
