"use client";

import { cn } from "@japra/ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useEscapeAndScrollLock, usePosOverlayPresence } from "./usePosOverlayPresence";

interface PosModalProps {
  open: boolean;
  onClose?: () => void;
  onExited?: () => void;
  dismissible?: boolean;
  ariaLabel?: string;
  maxWidthClassName?: string;
  panelClassName?: string;
  zIndexClassName?: string;
  children: ReactNode;
}

export function PosModal({
  open,
  onClose,
  onExited,
  dismissible = true,
  ariaLabel,
  maxWidthClassName = "max-w-lg",
  panelClassName,
  zIndexClassName = "z-50",
  children,
}: PosModalProps) {
  const { shouldRender, dataState } = usePosOverlayPresence(open, 180, onExited);
  useEscapeAndScrollLock(open, onClose, dismissible);

  if (!shouldRender) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 flex items-center justify-center p-3 sm:p-5",
        zIndexClassName,
      )}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        data-state={dataState}
        onClick={dismissible ? onClose : undefined}
        className="pos-overlay-backdrop fixed inset-0 bg-[var(--overlay-backdrop)] backdrop-blur-sm"
      />
      <div
        data-state={dataState}
        className={cn(
          "pos-modal-panel relative z-10 max-h-[calc(100svh-2rem)] w-full overflow-y-auto rounded-[var(--r-panel)] border border-line-strong bg-glass-strong p-5 shadow-[var(--shadow-elevated)] backdrop-blur-md sm:p-6",
          maxWidthClassName,
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface PosModalHeaderProps {
  icon: ReactNode;
  tone?: "accent" | "danger";
  title: ReactNode;
  subtitle?: ReactNode;
  subtitleMono?: boolean;
  divided?: boolean;
  onClose?: () => void;
  closeAriaLabel?: string;
  iconBoxSize?: "md" | "lg";
}

const HEADER_TONE_CLASSES = {
  accent: "border-accent-border bg-accent-soft text-accent-text",
  danger: "border-danger-border bg-danger-soft text-danger",
};

export function PosModalHeader({
  icon,
  tone = "accent",
  title,
  subtitle,
  subtitleMono = false,
  divided = true,
  onClose,
  closeAriaLabel = "Tutup dialog",
  iconBoxSize = "md",
}: PosModalHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3",
        divided && "border-b border-line pb-4",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-2xl border",
            iconBoxSize === "lg" ? "size-11" : "size-10",
            HEADER_TONE_CLASSES[tone],
          )}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold tracking-tight text-ink sm:text-lg">
            {title}
          </h2>
          {subtitle ? (
            <p
              className={cn(
                "mt-0.5 text-xs leading-relaxed text-muted",
                subtitleMono && "font-mono tabular-nums",
              )}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label={closeAriaLabel}
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-muted transition hover:border-line-strong hover:bg-surface-3 hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
