"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AuthCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  align?: "center" | "start";
  className?: string;
  children: ReactNode;
}

/** Shared accessible checkbox row for auth forms and MFA trust controls. */
export function AuthCheckbox({
  checked,
  onChange,
  disabled = false,
  align = "center",
  className,
  children,
}: AuthCheckboxProps) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-2.5 text-muted select-none",
        align === "start" ? "items-start text-[12px] leading-snug" : "items-center text-[12.5px]",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className={cn(
          "size-4 shrink-0 rounded border-line-strong accent-[var(--accent)]",
          align === "start" && "mt-0.5",
        )}
      />
      <span>{children}</span>
    </label>
  );
}
