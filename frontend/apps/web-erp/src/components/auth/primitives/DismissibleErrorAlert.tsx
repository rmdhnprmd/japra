"use client";

import type { ReactNode } from "react";
import { AlertTriangle, type LucideIcon, ShieldAlert, X } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { cn } from "@/lib/utils";
import { AuthButton } from "./AuthButton";
import { AuthCard } from "./AuthCard";

/** Formats HTTP status + error code into a consistent badge string. */
export function formatHttpErrorBadge(httpStatus: number, code: string): string {
  return httpStatus > 0 ? `${httpStatus} ${code}` : code;
}

/** Compact bottom metadata/action strip shared by dismissible auth and signup error banners. */
export function ErrorBannerFooterStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[11px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface ErrorStatusBadgeProps {
  text: string;
  icon?: LucideIcon;
  className?: string;
}

/** Monospace status badge shared across auth error and MFA gate alerts. */
export function ErrorStatusBadge({ text, icon: Icon, className }: ErrorStatusBadgeProps) {
  return (
    <StatusBadge
      tone="danger"
      shape="rounded"
      className={cn("gap-1.5 px-2 text-danger", className)}
    >
      {Icon ? <Icon className="size-3" aria-hidden /> : null}
      {text}
    </StatusBadge>
  );
}

interface InlineErrorAlertProps {
  message: string;
  icon?: LucideIcon;
  className?: string;
}

/** Compact non-dismissible error banner for inline operator/auth error messages. */
export function InlineErrorAlert({
  message,
  icon: Icon = AlertTriangle,
  className,
}: InlineErrorAlertProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft p-3 text-xs text-danger-ink",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

interface DismissibleErrorAlertProps {
  badgeText: string;
  title: string;
  message: string;
  onDismiss: () => void;
  icon?: LucideIcon;
  footer?: ReactNode;
  className?: string;
}

/** Standard dismissible auth error alert with status badge, body box, and optional footer strip. */
export function DismissibleErrorAlert({
  badgeText,
  title,
  message,
  onDismiss,
  icon: Icon = ShieldAlert,
  footer,
  className,
}: DismissibleErrorAlertProps) {
  return (
    <AuthCard role="alert" className={cn("mb-5 p-3.5 shadow-xs", className)}>
      <div className="flex items-center justify-between gap-2">
        <ErrorStatusBadge text={badgeText} />
        <AuthButton
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          <X className="size-3.5" aria-hidden />
        </AuthButton>
      </div>

      <div className="mt-2.5 rounded-lg border border-danger/60 bg-danger-soft p-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-danger-ink">{title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-danger-ink/90">{message}</p>
          </div>
        </div>
      </div>

      {footer}
    </AuthCard>
  );
}
