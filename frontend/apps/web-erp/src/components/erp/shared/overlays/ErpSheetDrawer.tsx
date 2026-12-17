"use client";

import { AlertCircle, X } from "lucide-react";
import type { FormEvent, ReactNode, RefObject } from "react";
import {
  ErpButton,
  type ErpButtonVariant,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
import { cn } from "@/lib/utils";

export interface ErpSheetDrawerShellProps {
  title: ReactNode;
  titleId: string;
  titleClassName?: string;
  titleBadge?: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeDisabled?: boolean;
  side?: "left" | "right";
  errorMessage?: string | null;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  headerClassName?: string;
  bodyClassName?: string;
  footer?: ReactNode;
  footerLeading?: ReactNode;
  footerActions?: ReactNode;
  cancelLabel?: string;
  submitLabel?: ReactNode;
  submitIcon?: ReactNode;
  submitVariant?: ErpButtonVariant;
  submitting?: boolean;
  submitDisabled?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Quiet-luxury architectural drawer shell with pinned header, optional error
 * banner, scrollable canvas, and pinned action footer matching `ErpSheetModal`.
 */
export function ErpSheetDrawerShell({
  title,
  titleId,
  titleClassName,
  titleBadge,
  subtitle,
  onClose,
  closeLabel = "Close panel",
  closeDisabled = false,
  side = "right",
  errorMessage,
  onSubmit,
  headerClassName,
  bodyClassName,
  footer: customFooter,
  footerLeading,
  footerActions,
  cancelLabel = "Cancel",
  submitLabel = "Save Changes",
  submitIcon,
  submitVariant = "primary",
  submitting = false,
  submitDisabled = false,
  className,
  children,
}: ErpSheetDrawerShellProps) {
  const shellClassName = cn(
    "flex h-full w-full flex-col bg-surface shadow-2xl",
    side === "left" ? "border-r border-line" : "border-l border-line",
    className,
  );

  const header = (
    <div
      className={cn(
        "flex shrink-0 items-start justify-between gap-4 border-b border-line bg-bg/45 px-5 py-4 sm:px-7",
        headerClassName,
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id={titleId}
            className={cn("text-[15px] font-semibold tracking-tight text-ink", titleClassName)}
          >
            {title}
          </h2>
          {titleBadge}
        </div>
        {subtitle ? (
          <p className="mt-0.5 truncate text-xs text-muted">{subtitle}</p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onClose}
        disabled={closeDisabled || submitting}
        aria-label={closeLabel}
        className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );

  const errorBanner = errorMessage ? (
    <div
      role="alert"
      className="flex shrink-0 items-start gap-2 border-b border-danger/20 bg-danger-soft/55 px-5 py-2.5 text-xs text-danger-ink sm:px-7"
    >
      <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
      <span className="min-w-0 leading-relaxed">{errorMessage}</span>
    </div>
  ) : null;

  const footer =
    customFooter !== undefined ? (
      customFooter
    ) : (
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-3 border-t border-line bg-bg/55 px-5 py-3.5 sm:px-7",
          footerLeading ? "justify-between" : "justify-end",
        )}
      >
        {footerLeading ? (
          <div className="min-w-0 text-xs text-muted">{footerLeading}</div>
        ) : null}

        <div className="flex items-center gap-2.5">
          {footerActions ?? (
            <>
              <ErpButton
                type="button"
                variant="secondary"
                size="md"
                rounded="xl"
                onClick={onClose}
                disabled={submitting}
                className="bg-surface px-4"
              >
                {cancelLabel}
              </ErpButton>
              <ErpButton
                type={onSubmit ? "submit" : "button"}
                variant={submitVariant}
                size="md"
                rounded="xl"
                disabled={submitting || submitDisabled}
                className="gap-1.5 px-4"
              >
                {submitIcon}
                <span>{submitLabel}</span>
              </ErpButton>
            </>
          )}
        </div>
      </div>
    );

  const inner = (
    <>
      {header}
      {errorBanner}
      <div className={cn("min-h-0 flex-1 overflow-y-auto", bodyClassName)}>{children}</div>
      {footer}
    </>
  );

  if (onSubmit) {
    return (
      <form onSubmit={onSubmit} className={shellClassName}>
        {inner}
      </form>
    );
  }

  return <div className={shellClassName}>{inner}</div>;
}

export interface ErpSheetDrawerProps extends ErpSheetDrawerShellProps {
  open: boolean;
  onExited?: () => void;
  panelClassName?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Full Quiet-Luxury slide-over drawer composing `ErpDrawer` and
 * `ErpSheetDrawerShell`.
 */
export function ErpSheetDrawer({
  open,
  onClose,
  onExited,
  side = "right",
  panelClassName = "w-full max-w-2xl",
  returnFocusRef,
  titleId,
  ...shellProps
}: ErpSheetDrawerProps) {
  return (
    <ErpDrawer
      open={open}
      onClose={onClose}
      onExited={onExited}
      side={side}
      ariaLabelledBy={titleId}
      panelClassName={panelClassName}
      returnFocusRef={returnFocusRef}
    >
      <ErpSheetDrawerShell
        titleId={titleId}
        onClose={onClose}
        side={side}
        {...shellProps}
      />
    </ErpDrawer>
  );
}
