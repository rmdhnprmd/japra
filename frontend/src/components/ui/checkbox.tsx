import * as React from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  checked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
  description?: string;
}

/**
 * Japra ERP Checkbox Component (CMP-003)
 *
 * Implements DS-000 Foundation Spec:
 * - 16x16px, 4px radius (--radius-sm)
 * - Off: #FFFFFF fill + 1px solid #E5E5E5
 * - On / Mixed: #171717 fill + #FAFAFA check or minus icon
 */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      checked = false,
      indeterminate = false,
      onCheckedChange,
      disabled,
      label,
      description,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="inline-flex items-start gap-2.5 select-none">
        <div className="relative flex items-center justify-center pt-0.5">
          <input
            type="checkbox"
            ref={ref}
            id={inputId}
            checked={checked}
            disabled={disabled}
            onChange={(e) => onCheckedChange?.(e.target.checked)}
            className="sr-only peer"
            {...props}
          />
          <label
            htmlFor={inputId}
            className={cn(
              "h-4 w-4 shrink-0 rounded-[4px] border transition-all duration-150 flex items-center justify-center cursor-pointer",
              "focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
              disabled && "cursor-not-allowed opacity-50",
              checked || indeterminate
                ? "bg-primary border-primary text-primary-foreground"
                : "bg-background border-input hover:border-foreground/30",
              className
            )}
          >
            {indeterminate ? (
              <Minus className="h-3 w-3 stroke-[3]" />
            ) : checked ? (
              <Check className="h-3 w-3 stroke-[3]" />
            ) : null}
          </label>
        </div>
        {(label || description) && (
          <label
            htmlFor={inputId}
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
);

Checkbox.displayName = "Checkbox";

