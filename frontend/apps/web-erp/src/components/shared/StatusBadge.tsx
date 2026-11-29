import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatusBadgeTone =
  | "neutral"
  | "surface"
  | "mint"
  | "sky"
  | "lavender"
  | "peach"
  | "warning"
  | "danger";

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  neutral: "border-line bg-bg text-ink",
  surface: "border-transparent bg-surface-2 text-ink",
  mint: "border-transparent bg-tint-mint text-[var(--tint-ink-mint)]",
  sky: "border-transparent bg-tint-sky text-[var(--tint-ink-sky)]",
  lavender: "border-transparent bg-tint-lavender text-[var(--tint-ink-lavender)]",
  peach: "border-transparent bg-tint-peach text-[var(--tint-ink-peach)]",
  warning: "border-warning/40 bg-warning/10 text-warning-ink",
  danger: "border-danger-border bg-danger-soft text-danger-ink",
};

export interface StatusBadgeProps {
  tone?: StatusBadgeTone;
  mono?: boolean;
  shape?: "pill" | "rounded";
  className?: string;
  title?: string;
  children: ReactNode;
}

/**
 * Standardized status badge shared across auth, onboarding, and ERP views.
 */
export function StatusBadge({
  tone = "neutral",
  mono = true,
  shape = "pill",
  className,
  title,
  children,
}: StatusBadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap border px-2.5 py-0.5 text-[10px] font-semibold",
        shape === "pill" ? "rounded-full" : "rounded",
        mono && "font-mono",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
