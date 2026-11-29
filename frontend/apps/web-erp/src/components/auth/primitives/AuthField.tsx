"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const AUTH_INPUT_BASE_CLASS =
  "h-11 w-full rounded-lg border border-line-strong bg-surface font-mono text-[13.5px] text-ink placeholder:text-muted/70 transition-[border-color,box-shadow] focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-50";

interface AuthFieldProps {
  htmlFor?: string;
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function AuthField({ htmlFor, label, hint, children, className }: AuthFieldProps) {
  const renderedHint =
    typeof hint === "string" ? (
      <span className="font-mono text-[11px] text-muted">{hint}</span>
    ) : (
      hint
    );

  return (
    <div className={cn("space-y-1.5", className)}>
      {renderedHint ? (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink">
            {label}
          </label>
          {renderedHint}
        </div>
      ) : (
        <label htmlFor={htmlFor} className="block text-[12.5px] font-medium text-ink">
          {label}
        </label>
      )}
      {children}
    </div>
  );
}
