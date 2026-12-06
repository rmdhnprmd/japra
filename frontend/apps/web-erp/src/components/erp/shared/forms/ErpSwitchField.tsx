"use client";

import type { ReactNode } from "react";
import { ErpSwitch } from "@/components/erp/shared/forms/ErpFormSwitch";
import { cn } from "@/lib/utils";

export interface ErpSwitchFieldProps {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Optional trailing hint rendered beside the label (e.g. "Auto" / "Locked"). */
  badge?: ReactNode;
  className?: string;
}

/**
 * Labelled on/off setting row: title + supporting copy on the left, `ErpSwitch` on the right.
 * Clicking the label toggles the switch. Use for single boolean flags inside sheet forms.
 */
export function ErpSwitchField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  badge,
  className,
}: ErpSwitchFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;

  return (
    <div className={cn("flex items-start justify-between gap-6", className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className={cn(
              "text-xs font-medium text-ink",
              disabled ? "cursor-not-allowed" : "cursor-pointer",
            )}
          >
            {label}
          </label>
          {badge}
        </div>
        {description ? (
          <p
            id={descriptionId}
            className="mt-1 max-w-[62ch] text-[11.5px] leading-relaxed text-muted"
          >
            {description}
          </p>
        ) : null}
      </div>
      <ErpSwitch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        ariaDescribedBy={descriptionId}
        className="mt-0.5"
      />
    </div>
  );
}
