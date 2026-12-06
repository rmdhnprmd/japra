"use client";

import { cn } from "@/lib/utils";

export interface ErpSegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface ErpSegmentedControlProps<T extends string | number> {
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  options: ReadonlyArray<ErpSegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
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
  disabled = false,
  className,
}: ErpSegmentedControlProps<T>) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "mt-1.5 grid h-10 w-full auto-cols-fr grid-flow-col items-center gap-1 rounded-xl border border-line bg-bg/70 p-1",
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
              "inline-flex h-full cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed",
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
