"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ErpSegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
}

export interface ErpSegmentedControlProps<T extends string | number> {
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  options: ReadonlyArray<ErpSegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  size?: "md" | "sm";
  disabled?: boolean;
  className?: string;
}

/**
 * Quiet-luxury segmented radio control for 2–5 discrete choices (e.g. link
 * expiry durations, billing intervals, or view scopes).
 */
export function ErpSegmentedControl<T extends string | number>({
  id,
  ariaLabel,
  ariaLabelledBy,
  options,
  value,
  onChange,
  size = "md",
  disabled = false,
  className,
}: ErpSegmentedControlProps<T>) {
  const isCompact = size === "sm";

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "grid w-full auto-cols-fr grid-flow-col items-center border border-line bg-bg/70",
        isCompact ? "h-8 gap-0.5 rounded-lg p-0.5" : "mt-1.5 h-10 gap-1 rounded-xl p-1",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-full cursor-pointer items-center justify-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed",
              isCompact ? "rounded-md px-1.5 text-[11px] tabular-nums" : "rounded-lg px-2.5 text-xs",
              selected
                ? "bg-surface font-semibold text-ink shadow-2xs ring-1 ring-line/80"
                : "font-medium text-muted hover:text-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
