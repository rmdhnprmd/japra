"use client";

import type { ChangeEvent, HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AUTH_INPUT_BASE_CLASS, AuthField } from "./AuthField";

interface AuthTextFieldProps {
  id: string;
  name?: string;
  label: string;
  hint?: ReactNode;
  leftIcon?: ReactNode;
  prefix?: ReactNode;
  type?: "text" | "email" | "tel";
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputClassName?: string;
}

export function AuthTextField({
  id,
  name,
  label,
  hint,
  leftIcon,
  prefix,
  type = "text",
  inputMode,
  autoComplete,
  required = false,
  disabled = false,
  value,
  onChange,
  placeholder,
  inputClassName,
}: AuthTextFieldProps) {
  const sharedInputProps: InputHTMLAttributes<HTMLInputElement> = {
    id,
    name,
    type,
    inputMode,
    autoComplete,
    required,
    disabled,
    value,
    placeholder,
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
  };

  return (
    <AuthField htmlFor={id} label={label} hint={hint}>
      {prefix ? (
        <div className="flex h-11 overflow-hidden rounded-lg border border-line-strong bg-surface transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
          <span
            aria-hidden
            className="inline-flex shrink-0 items-center border-r border-line bg-surface-2 px-3 font-mono text-[12.5px] font-semibold text-muted"
          >
            {prefix}
          </span>
          <input
            {...sharedInputProps}
            className={cn(
              "h-full w-full bg-transparent px-3 font-mono text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-50",
              inputClassName,
            )}
          />
        </div>
      ) : (
        <div className="relative">
          {leftIcon ? (
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              {leftIcon}
            </span>
          ) : null}
          <input
            {...sharedInputProps}
            className={cn(
              AUTH_INPUT_BASE_CLASS,
              "pr-3.5",
              leftIcon ? "pl-9.5" : "pl-3.5",
              inputClassName,
            )}
          />
        </div>
      )}
    </AuthField>
  );
}
