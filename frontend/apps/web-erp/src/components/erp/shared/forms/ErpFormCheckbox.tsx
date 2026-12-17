"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ErpCheckboxProps = Omit<ComponentPropsWithRef<"input">, "type">;

/**
 * Standalone standardized ERP checkbox control for tables and permission matrices.
 */
export function ErpCheckbox({ className, ref, ...props }: ErpCheckboxProps) {
  return (
    <input
      ref={ref}
      type="checkbox"
      {...props}
      className={cn("rounded border-line-strong accent-accent disabled:opacity-60", className)}
    />
  );
}

interface ErpCheckboxFieldProps extends ErpCheckboxProps {
  label: ReactNode;
  description?: ReactNode;
  boxed?: boolean;
  alignTop?: boolean;
  labelClassName?: string;
}

/**
 * Standardized ERP checkbox field supporting inline and boxed layouts.
 */
export function ErpCheckboxField({
  label,
  description,
  boxed = false,
  alignTop = false,
  className,
  labelClassName,
  ...props
}: ErpCheckboxFieldProps) {
  return (
    <label
      className={cn(
        "flex gap-2 text-xs text-ink",
        alignTop ? "items-start" : "items-center",
        boxed && "rounded-lg border border-line bg-bg px-3 py-2",
        props.disabled && "opacity-60",
        labelClassName,
      )}
    >
      <ErpCheckbox {...props} className={cn(alignTop && "mt-0.5", className)} />
      <span>
        {label}
        {description ? <span className="block text-[11px] text-muted">{description}</span> : null}
      </span>
    </label>
  );
}
