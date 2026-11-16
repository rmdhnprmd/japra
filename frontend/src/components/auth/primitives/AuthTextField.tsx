"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AuthTextFieldProps {
  id: string;
  name?: string;
  label: string;
  hint?: ReactNode;
  leftIcon?: ReactNode;
  type?: "text" | "email";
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
  type = "text",
  autoComplete,
  required = false,
  disabled = false,
  value,
  onChange,
  placeholder,
  inputClassName,
}: AuthTextFieldProps) {
  return (
    <div className="space-y-1.5">
      {hint ? (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className="text-[12.5px] font-medium text-ink">
            {label}
          </label>
          {hint}
        </div>
      ) : (
        <label htmlFor={id} className="block text-[12.5px] font-medium text-ink">
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon ? (
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
            {leftIcon}
          </span>
        ) : null}
        <input
          id={id}
          name={name}
          type={type}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={cn(
            "h-11 w-full rounded-lg border border-line-strong bg-surface pr-3.5 font-mono text-[13.5px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none disabled:opacity-50",
            leftIcon ? "pl-9.5" : "pl-3.5",
            inputClassName,
          )}
        />
      </div>
    </div>
  );
}

