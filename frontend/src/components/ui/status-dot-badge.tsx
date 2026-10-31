import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusTone =
  | "success"
  | "warning"
  | "destructive"
  | "neutral"
  | "info";

export interface StatusDotBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  label: string;
  pulse?: boolean;
}

/**
 * Japra ERP Status Dot Badge (DesignUI-system.md Principle 4 & CMP-005)
 *
 * Implements WCAG 2.2 AA accessible status:
 * Pairs a 6px semantic color dot with an explicit readable text label.
 */
export function StatusDotBadge({
  tone = "neutral",
  label,
  pulse = false,
  className,
  ...props
}: StatusDotBadgeProps) {
  const toneMap: Record<
    StatusTone,
    { dot: string; container: string; text: string }
  > = {
    success: {
      dot: "bg-emerald-500",
      container: "bg-emerald-50/70 border-emerald-200/60 dark:bg-emerald-950/30 dark:border-emerald-900/40",
      text: "text-emerald-700 dark:text-emerald-300",
    },
    warning: {
      dot: "bg-amber-500",
      container: "bg-amber-50/70 border-amber-200/60 dark:bg-amber-950/30 dark:border-amber-900/40",
      text: "text-amber-700 dark:text-amber-300",
    },
    destructive: {
      dot: "bg-red-600",
      container: "bg-red-50/70 border-red-200/60 dark:bg-red-950/30 dark:border-red-900/40",
      text: "text-red-700 dark:text-red-300",
    },
    info: {
      dot: "bg-blue-500",
      container: "bg-blue-50/70 border-blue-200/60 dark:bg-blue-950/30 dark:border-blue-900/40",
      text: "text-blue-700 dark:text-blue-300",
    },
    neutral: {
      dot: "bg-neutral-400",
      container: "bg-neutral-100/70 border-neutral-200/60 dark:bg-neutral-900/50 dark:border-neutral-800",
      text: "text-neutral-700 dark:text-neutral-300",
    },
  };

  const current = toneMap[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-[12px] font-medium font-sans select-none",
        current.container,
        current.text,
        className
      )}
      {...props}
    >
      <span className="relative flex h-2 w-2 items-center justify-center">
        {pulse && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              current.dot
            )}
          />
        )}
        <span
          className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", current.dot)}
        />
      </span>
      <span>{label}</span>
    </span>
  );
}

