"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentPropsWithRef, type ReactNode } from "react";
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
  showPasswordToggle?: boolean;
  containerClassName?: string;
}

export function ErpInput({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  mutedDisabled = false,
  noMargin = false,
  showPasswordToggle = true,
  containerClassName,
  className,
  type,
  ...props
}: ErpInputProps) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPasswordWithToggle = type === "password" && showPasswordToggle;

  if (!isPasswordWithToggle) {
    return (
      <input
        {...props}
        type={type}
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

  return (
    <div className={cn("relative", !noMargin && "mt-1", containerClassName)}>
      <input
        {...props}
        type={passwordVisible ? "text" : "password"}
        className={cn(
          erpControlClasses({
            sizeVariant,
            mono,
            rounded,
            mutedDisabled: mutedDisabled || Boolean(props.disabled),
            noMargin: true,
            className,
          }),
          sizeVariant === "compact" ? "pr-8" : "pr-9",
        )}
      />
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => setPasswordVisible((prev) => !prev)}
        aria-label={passwordVisible ? "Hide password" : "Show password"}
        aria-pressed={passwordVisible}
        className={cn(
          "absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50",
          sizeVariant === "compact" ? "size-6" : "size-7",
        )}
      >
        {passwordVisible ? (
          <EyeOff className={sizeVariant === "compact" ? "size-3.5" : "size-4"} aria-hidden />
        ) : (
          <Eye className={sizeVariant === "compact" ? "size-3.5" : "size-4"} aria-hidden />
        )}
      </button>
    </div>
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
