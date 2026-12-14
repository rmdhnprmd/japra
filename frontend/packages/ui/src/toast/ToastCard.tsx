"use client";

import { X } from "lucide-react";
import { cn } from "../index";
import { ToastToneIcon } from "./ToastToneIcon";
import type { ToastCardProps } from "./types";

/**
 * Quiet-luxury frosted toast card decoupled from `react-hot-toast` internals,
 * reusable inside `ToastBarItem`, custom toast renders, or preview surfaces.
 */
export function ToastCard({
  tone = "default",
  icon,
  children,
  ariaProps,
  onDismiss,
  dismissLabel = "Dismiss notification",
  className,
  style,
}: ToastCardProps) {
  return (
    <div
      style={style}
      className={cn(
        "group relative flex w-full items-start gap-3 overflow-hidden rounded-[14px] border border-line bg-[var(--glass-strong)] px-3.5 py-2.5 font-sans text-ink backdrop-blur-xl shadow-[inset_0_1px_0_var(--glass-highlight),var(--shadow-elevated,var(--shadow-glass))] transition-[border-color,box-shadow] duration-200 hover:border-line-strong",
        className,
      )}
    >
      {icon ?? <ToastToneIcon tone={tone} />}

      <div
        {...ariaProps}
        className="min-w-0 flex-1 py-[2.5px] text-left text-[13px] font-medium leading-[1.4] tracking-[-0.01em] text-ink tabular-nums"
      >
        {children}
      </div>

      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted/70 transition-colors duration-150 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
