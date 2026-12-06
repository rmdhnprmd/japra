"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type FieldSize = "default" | "compact";
export type FieldRadius = "lg" | "xl";

export function erpControlClasses({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  mutedDisabled = false,
  noMargin = false,
  className,
}: {
  sizeVariant?: FieldSize;
  mono?: boolean;
  rounded?: FieldRadius;
  mutedDisabled?: boolean;
  noMargin?: boolean;
  className?: string;
}) {
  return cn(
    !noMargin && "mt-1",
    "w-full border border-line-strong bg-bg text-ink outline-none transition focus:border-accent disabled:opacity-60",
    rounded === "xl" ? "rounded-xl" : "rounded-lg",
    sizeVariant === "compact" ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs",
    mono && "font-mono",
    mutedDisabled && "border-line bg-bg/60 text-muted",
    className,
  );
}

interface ErpFormFieldProps {
  htmlFor?: string;
  label: ReactNode;
  labelAction?: ReactNode;
  srOnlyLabel?: boolean;
  required?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  size?: FieldSize;
  labelTone?: "ink" | "muted";
  className?: string;
  children: ReactNode;
}

export function ErpFormField({
  htmlFor,
  label,
  labelAction,
  srOnlyLabel = false,
  required = false,
  hint,
  error,
  size = "default",
  labelTone = "ink",
  className,
  children,
}: ErpFormFieldProps) {
  return (
    <div className={className}>
      <div className={cn(labelAction && "flex items-center justify-between gap-2")}>
        <label
          htmlFor={htmlFor}
          className={cn(
            srOnlyLabel ? "sr-only" : "block font-medium",
            !srOnlyLabel && (size === "compact" ? "text-[11px]" : "text-xs"),
            !srOnlyLabel && (labelTone === "muted" ? "text-muted" : "text-ink"),
          )}
        >
          {label}
          {required ? " *" : null}
        </label>
        {labelAction}
      </div>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-[11px] font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
