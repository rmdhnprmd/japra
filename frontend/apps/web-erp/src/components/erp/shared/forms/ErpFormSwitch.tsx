"use client";

import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";

export interface ErpSwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Standardized accessible toggle switch (`role="switch"`) aligned with ERP accent tokens.
 */
export function ErpSwitch({
  id,
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
  ariaDescribedBy,
  size = "md",
  className,
}: ErpSwitchProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onCheckedChange(!checked);
  }

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
        size === "sm" ? "h-4 w-7" : "h-5 w-9",
        checked ? "bg-accent" : "bg-line-strong",
        className,
      )}
    >
      <span
        className={cn(
          "inline-block transform rounded-full shadow-xs transition-transform",
          size === "sm" ? "size-2.5" : "size-3.5",
          checked
            ? cn(size === "sm" ? "translate-x-3.5" : "translate-x-4.5", "bg-accent-ink")
            : "translate-x-1 bg-surface",
        )}
      />
    </button>
  );
}
