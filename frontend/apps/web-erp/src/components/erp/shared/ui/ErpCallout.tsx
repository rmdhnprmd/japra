"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ErpCalloutTone =
  | "warning"
  | "warningSoft"
  | "caution"
  | "danger"
  | "success"
  | "accent"
  | "lavender"
  | "neutral";

const CALLOUT_TONES: Record<ErpCalloutTone, string> = {
  warning: "border-warning/40 bg-tint-peach text-[var(--tint-ink-peach)]",
  warningSoft: "border-warning/35 bg-tint-peach/40 text-muted",
  caution: "border-warning/40 bg-warning/10 text-ink",
  danger: "border-danger-border bg-danger-soft text-danger-ink",
  success: "border-positive/35 bg-tint-mint text-[var(--tint-ink-mint)]",
  accent: "border-accent/40 bg-accent/10 text-ink",
  lavender: "border-accent/40 bg-tint-lavender/80 text-[var(--tint-ink-lavender)]",
  neutral: "border-line bg-surface-2 text-muted",
};

const CALLOUT_SIZES = {
  sm: "rounded-xl p-3 text-[11.5px]",
  md: "rounded-xl px-4 py-3 text-xs",
  banner: "rounded-[14px] px-4 py-3 text-xs",
  strip: "rounded-none border-x-0 border-t-0 px-4 py-2 text-xs",
} as const;

interface ErpCalloutProps {
  tone?: ErpCalloutTone;
  size?: keyof typeof CALLOUT_SIZES;
  icon?: ReactNode;
  align?: "start" | "center";
  role?: "alert" | "status";
  className?: string;
  children: ReactNode;
}

/**
 * Shared semantic callout / notice container across ERP panels, modals, and drawers.
 */
export function ErpCallout({
  tone = "warning",
  size = "md",
  icon,
  align = "start",
  role,
  className,
  children,
}: ErpCalloutProps) {
  return (
    <div
      role={role}
      className={cn(
        "border",
        CALLOUT_TONES[tone],
        CALLOUT_SIZES[size],
        icon && cn("flex gap-2", align === "center" ? "items-center" : "items-start"),
        className,
      )}
    >
      {icon}
      {icon ? <div className="min-w-0 flex-1">{children}</div> : children}
    </div>
  );
}
