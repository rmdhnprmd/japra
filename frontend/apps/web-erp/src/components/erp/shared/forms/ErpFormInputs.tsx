"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  erpControlClasses,
  type FieldRadius,
  type FieldSize,
} from "./ErpFormField";

interface ErpInputProps extends ComponentPropsWithRef<"input"> {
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
      className={erpControlClasses({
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
  type?: "password" | "text";
  onValueChange?: (digits: string) => void;
}

/**
 * Standardized numeric PIN / verification code input (6–8 digits) stripping non-digit characters.
 */
export function ErpPinInput({
  type = "password",
  maxLength = 8,
  onValueChange,
  onChange,
  ...props
}: ErpPinInputProps) {
  return (
    <ErpInput
      {...props}
      type={type}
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

interface ErpAffixedInputProps extends Omit<ComponentPropsWithRef<"input">, "prefix"> {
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
