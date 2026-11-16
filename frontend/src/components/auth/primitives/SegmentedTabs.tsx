"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedTabOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  onPrefetch?: () => void;
}

interface SegmentedTabsProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<SegmentedTabOption<T>>;
  onChange: (next: T) => void;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: "min-h-8 gap-1.5 px-2 text-[12px]",
  md: "min-h-9 gap-1.5 px-2.5 text-[12.5px]",
  lg: "min-h-9 px-3 text-[13px]",
} as const;

export function SegmentedTabs<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  size = "md",
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid grid-cols-2 rounded-lg border border-line bg-surface-2 p-1"
    >
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.id)}
            onMouseEnter={option.onPrefetch}
            onFocus={option.onPrefetch}
            className={cn(
              "inline-flex items-center justify-center rounded-md transition-colors",
              SIZE_CLASSES[size],
              selected
                ? "border border-line bg-surface font-semibold text-ink shadow-xs"
                : "font-medium text-muted hover:text-ink",
            )}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

