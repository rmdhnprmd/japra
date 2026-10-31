import * as React from "react";
import { cn } from "@/lib/utils";

export interface SwitchProps {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  id?: string;
  className?: string;
}

/**
 * Japra ERP Switch Component (CMP-003)
 *
 * Implements DS-000 Foundation Spec:
 * - 36x20px pill track (999px radius), 2px inner padding
 * - 16x16px knob (#FFFFFF)
 * - On: #171717 track fill
 * - Off: #E5E5E5 track fill
 */
export function Switch({
  checked = false,
  onCheckedChange,
  disabled = false,
  label,
  description,
  id,
  className,
}: SwitchProps) {
  const generatedId = React.useId();
  const switchId = id || generatedId;

  return (
    <div className={cn("inline-flex items-center gap-3 select-none", className)}>
      <button
        type="button"
        role="switch"
        id={switchId}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={cn(
          "relative inline-flex h-[20px] w-[36px] shrink-0 cursor-pointer rounded-full p-[2px] transition-colors duration-200 ease-in-out",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          disabled && "cursor-not-allowed opacity-50",
          checked ? "bg-primary" : "bg-neutral-200 dark:bg-neutral-700"
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-[16px] w-[16px] rounded-full bg-white shadow-xs transition duration-200 ease-in-out",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </button>

      {(label || description) && (
        <label
          htmlFor={switchId}
          className={cn(
            "flex flex-col text-left cursor-pointer",
            disabled && "cursor-not-allowed opacity-50"
          )}
        >
          {label && (
            <span className="text-[13px] font-medium text-foreground font-sans">
              {label}
            </span>
          )}
          {description && (
            <span className="text-[12px] text-muted-foreground font-sans">
              {description}
            </span>
          )}
        </label>
      )}
    </div>
  );
}

