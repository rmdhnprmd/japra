"use client";

import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

type FieldSize = "default" | "compact";
type FieldRadius = "lg" | "xl";

function controlClasses({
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
  required?: boolean;
  hint?: ReactNode;
  size?: FieldSize;
  labelTone?: "ink" | "muted";
  className?: string;
  children: ReactNode;
}

export function ErpFormField({
  htmlFor,
  label,
  labelAction,
  required = false,
  hint,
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
            "block font-medium",
            size === "compact" ? "text-[11px]" : "text-xs",
            labelTone === "muted" ? "text-muted" : "text-ink",
          )}
        >
          {label}
          {required ? " *" : null}
        </label>
        {labelAction}
      </div>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}

interface ErpInputProps extends InputHTMLAttributes<HTMLInputElement> {
  sizeVariant?: FieldSize;
  mono?: boolean;
  rounded?: FieldRadius;
  mutedDisabled?: boolean;
  noMargin?: boolean;
}

export function ErpInput({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  mutedDisabled = false,
  noMargin = false,
  className,
  ...props
}: ErpInputProps) {
  return (
    <input
      {...props}
      className={controlClasses({
        sizeVariant,
        mono,
        rounded,
        mutedDisabled: mutedDisabled || Boolean(props.disabled),
        noMargin,
        className,
      })}
    />
  );
}

interface ErpPinInputProps extends Omit<ErpInputProps, "type" | "inputMode" | "mono"> {
  onValueChange?: (digits: string) => void;
}

/**
 * Standardized numeric PIN input (6–8 digits) stripping non-digit characters.
 */
export function ErpPinInput({
  maxLength = 8,
  onValueChange,
  onChange,
  ...props
}: ErpPinInputProps) {
  return (
    <ErpInput
      {...props}
      type="password"
      inputMode="numeric"
      mono
      maxLength={maxLength}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        if (onValueChange) {
          onValueChange(digits);
        }
        if (onChange) {
          e.target.value = digits;
          onChange(e);
        }
      }}
    />
  );
}

interface ErpAffixedInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  prefix?: ReactNode;
  suffix?: ReactNode;
  mono?: boolean;
  containerClassName?: string;
  inputClassName?: string;
}

/**
 * Standardized bordered input wrapper supporting inline prefix/suffix units (e.g., "Rp", "bd").
 */
export function ErpAffixedInput({
  prefix,
  suffix,
  mono = true,
  containerClassName,
  inputClassName,
  className,
  ...props
}: ErpAffixedInputProps) {
  return (
    <div
      className={cn(
        "flex h-9 items-center rounded-lg border border-line-strong/85 bg-surface px-2.5 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15",
        props.disabled && "opacity-60",
        containerClassName,
      )}
    >
      {prefix ? (
        <span className="select-none text-[11px] font-medium text-muted">{prefix}</span>
      ) : null}
      <input
        {...props}
        className={cn(
          "w-full min-w-0 bg-transparent text-xs font-medium tabular-nums text-ink outline-none",
          mono && "font-mono",
          inputClassName,
          className,
        )}
      />
      {suffix ? (
        <span className="select-none text-[10.5px] font-medium text-muted">{suffix}</span>
      ) : null}
    </div>
  );
}

interface ErpSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  sizeVariant?: FieldSize;
  mono?: boolean;
  rounded?: FieldRadius;
  noMargin?: boolean;
}

export function ErpSelect({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  noMargin = false,
  className,
  children,
  ...props
}: ErpSelectProps) {
  return (
    <select
      {...props}
      className={controlClasses({ sizeVariant, mono, rounded, noMargin, className })}
    >
      {children}
    </select>
  );
}

interface ErpTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  sizeVariant?: FieldSize;
  rounded?: FieldRadius;
  noMargin?: boolean;
}

export function ErpTextarea({
  sizeVariant = "default",
  rounded = "lg",
  noMargin = false,
  className,
  ...props
}: ErpTextareaProps) {
  return (
    <textarea
      {...props}
      className={controlClasses({ sizeVariant, rounded, noMargin, className })}
    />
  );
}
