"use client";

import { X } from "lucide-react";
import type { FormEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpButton } from "../forms/ErpFormPrimitives";

interface ErpDrawerFrameProps {
  eyebrow?: ReactNode;
  eyebrowClassName?: string;
  title: ReactNode;
  titleId?: string;
  titleClassName?: string;
  titleBadge?: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeDisabled?: boolean;
  surface?: "surface" | "bg";
  headerClassName?: string;
  bodyClassName?: string;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Standardized drawer shell with sticky header, scrollable body, and optional footer.
 */
export function ErpDrawerFrame({
  eyebrow,
  eyebrowClassName,
  title,
  titleId,
  titleClassName,
  titleBadge,
  subtitle,
  onClose,
  closeLabel = "Close panel",
  closeDisabled = false,
  surface = "surface",
  headerClassName,
  bodyClassName,
  onSubmit,
  footer,
  className,
  children,
}: ErpDrawerFrameProps) {
  const containerClassName = cn(
    "flex h-full w-full flex-col border-l border-line shadow-2xl",
    surface === "bg" ? "bg-bg" : "bg-surface",
    className,
  );

  const inner = (
    <>
      <div
        className={cn(
          "flex items-start justify-between gap-3 border-b border-line bg-surface px-6 py-4",
          headerClassName,
        )}
      >
        <div className="min-w-0">
          {eyebrow ? (
            <p className={cn("font-mono text-[11px] font-semibold text-accent", eyebrowClassName)}>
              {eyebrow}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id={titleId}
              className={cn("font-display text-base font-semibold text-ink", titleClassName)}
            >
              {title}
            </h2>
            {titleBadge}
          </div>
          {subtitle ? <div className="mt-0.5 text-xs text-muted">{subtitle}</div> : null}
        </div>
        <ErpButton
          variant="ghost"
          onClick={onClose}
          disabled={closeDisabled}
          aria-label={closeLabel}
          className="shrink-0 p-1.5"
        >
          <X className="size-4" aria-hidden />
        </ErpButton>
      </div>

      <div className={cn("flex-1 overflow-y-auto p-6", bodyClassName)}>{children}</div>

      {footer}
    </>
  );

  if (onSubmit) {
    return (
      <form onSubmit={onSubmit} className={containerClassName}>
        {inner}
      </form>
    );
  }

  return <div className={containerClassName}>{inner}</div>;
}
