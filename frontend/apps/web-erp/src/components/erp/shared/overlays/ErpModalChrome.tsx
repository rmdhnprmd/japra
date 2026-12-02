"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpButton, type ErpButtonVariant } from "../forms/ErpFormPrimitives";
import { ErpCallout } from "../ui/ErpCallout";

interface ErpModalHeaderProps {
  eyebrow?: ReactNode;
  eyebrowTone?: "accent" | "danger";
  title: ReactNode;
  titleId?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  closeLabel?: string;
  closeIconOnly?: boolean;
  align?: "start" | "center";
}

export function ErpModalHeader({
  eyebrow,
  eyebrowTone = "accent",
  title,
  titleId,
  subtitle,
  actions,
  onClose,
  closeDisabled = false,
  closeLabel = "Close",
  closeIconOnly = false,
  align = "start",
}: ErpModalHeaderProps) {
  const closeButton = (
    <ErpButton
      variant="ghost"
      onClick={onClose}
      disabled={closeDisabled}
      aria-label={closeIconOnly ? closeLabel : undefined}
      className="shrink-0 px-2 py-1 font-normal"
    >
      {closeIconOnly ? "✕" : closeLabel}
    </ErpButton>
  );

  return (
    <div
      className={cn(
        "flex justify-between gap-3 border-b border-line pb-3",
        actions && "flex-wrap",
        align === "center" ? "items-center" : "items-start",
      )}
    >
      <div>
        {eyebrow ? (
          <p
            className={cn(
              "font-mono text-[11px] font-semibold",
              eyebrowTone === "danger" ? "text-danger-ink" : "text-accent",
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        <h2 id={titleId} className="font-display text-base font-semibold text-ink">
          {title}
        </h2>
        {subtitle ? <div className="mt-0.5 text-[11px] text-muted">{subtitle}</div> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
          {closeButton}
        </div>
      ) : (
        closeButton
      )}
    </div>
  );
}

interface ErpModalFrameProps extends ErpModalHeaderProps {
  scrollable?: boolean;
  className?: string;
  children: ReactNode;
}

export function ErpModalFrame({
  scrollable = true,
  className,
  children,
  ...headerProps
}: ErpModalFrameProps) {
  return (
    <div
      className={cn(
        "w-full rounded-2xl border border-line bg-surface p-6 shadow-xl",
        scrollable && "max-h-[90vh] overflow-y-auto",
        className,
      )}
    >
      <ErpModalHeader {...headerProps} />
      {children}
    </div>
  );
}

export function ErpModalError({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) {
  if (!message) return null;
  return (
    <ErpCallout
      tone="danger"
      size="md"
      role="alert"
      className={cn("px-3.5 py-2.5", className)}
    >
      {message}
    </ErpCallout>
  );
}

interface ErpModalFooterProps {
  leading?: ReactNode;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: ReactNode;
  submitting?: boolean;
  submitDisabled?: boolean;
  submitType?: "submit" | "button";
  submitTone?: "accent" | "cta" | "danger" | "positive" | "warning";
  onSubmitClick?: () => void;
  submitIcon?: ReactNode;
  buttonRounded?: "lg" | "xl";
  bordered?: boolean;
  className?: string;
  children?: ReactNode;
}

const SUBMIT_TONE_VARIANT: Record<NonNullable<ErpModalFooterProps["submitTone"]>, ErpButtonVariant> = {
  accent: "primary",
  cta: "cta",
  danger: "danger",
  positive: "positive",
  warning: "warning",
};

export function ErpModalFooter({
  leading,
  onCancel,
  cancelLabel = "Cancel",
  submitLabel = "Save",
  submitting = false,
  submitDisabled = false,
  submitType = "submit",
  submitTone = "accent",
  onSubmitClick,
  submitIcon,
  buttonRounded = "lg",
  bordered = true,
  className,
  children,
}: ErpModalFooterProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        leading ? "justify-between" : "justify-end",
        bordered ? "border-t border-line pt-3" : "pt-2",
        className,
      )}
    >
      {leading ? <div>{leading}</div> : null}
      <div className="flex items-center gap-2">
        {children ?? (
          <>
            {onCancel ? (
              <ErpButton
                variant="secondary"
                rounded={buttonRounded}
                onClick={onCancel}
                disabled={submitting}
              >
                {cancelLabel}
              </ErpButton>
            ) : null}
            <ErpButton
              type={submitType}
              variant={SUBMIT_TONE_VARIANT[submitTone]}
              rounded={buttonRounded}
              onClick={onSubmitClick}
              disabled={submitting || submitDisabled}
            >
              {submitIcon}
              <span>{submitLabel}</span>
            </ErpButton>
          </>
        )}
      </div>
    </div>
  );
}
