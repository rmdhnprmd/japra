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
  size?: "xs" | "sm" | "md" | "lg";
  layout?: "full" | "inline";
}

const SIZE_CLASSES = {
  xs: "px-2.5 py-1 text-[11.5px]",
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
  layout = "full",
}: SegmentedTabsProps<T>) {
  const isInline = layout === "inline";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "border border-line bg-surface-2",
        isInline ? "inline-flex rounded-md p-0.5" : "grid grid-cols-2 rounded-lg p-1",
      )}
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
              "inline-flex items-center justify-center transition-colors",
              isInline ? "rounded" : "rounded-md",
              SIZE_CLASSES[size],
              selected
                ? cn(
                    "bg-surface font-semibold text-ink shadow-xs",
                    !isInline && "border border-line",
                  )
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
