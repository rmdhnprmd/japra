"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ErpRadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/**
 * Standalone standardized ERP radio input control.
 */
export function ErpRadio({ className, ...props }: ErpRadioProps) {
  return (
    <input
      type="radio"
      {...props}
      className={cn("border-line-strong accent-accent disabled:opacity-60", className)}
    />
  );
}

interface ErpRadioFieldProps extends ErpRadioProps {
  label: ReactNode;
  description?: ReactNode;
  boxed?: boolean;
  alignTop?: boolean;
  labelClassName?: string;
}

/**
 * Standardized ERP radio option supporting compact inline and boxed card layouts.
 */
export function ErpRadioField({
  label,
  description,
  boxed = false,
  alignTop = false,
  className,
  labelClassName,
  ...props
}: ErpRadioFieldProps) {
  return (
    <label
      className={cn(
        boxed
          ? cn(
              "flex gap-2 rounded-lg border px-3 py-2 text-xs text-ink transition",
              alignTop ? "items-start" : "items-center",
              props.checked ? "border-accent/60 bg-accent-soft" : "border-line bg-bg",
            )
          : cn(
              "inline-flex gap-1.5 text-xs text-ink",
              alignTop ? "items-start" : "items-center",
            ),
        props.disabled && "opacity-60",
        labelClassName,
      )}
    >
      <ErpRadio {...props} className={cn(alignTop && "mt-0.5", className)} />
      <span>
        {label}
        {description ? <span className="block text-[11px] text-muted">{description}</span> : null}
      </span>
    </label>
  );
}
