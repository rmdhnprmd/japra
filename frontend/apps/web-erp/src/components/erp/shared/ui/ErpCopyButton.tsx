"use client";

import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { ErpButton, type ErpButtonVariant } from "@/components/erp/shared/forms/ErpFormButtons";
import { useClipboardCopy } from "@/components/shared/useClipboardCopy";
import { cn } from "@/lib/utils";

export interface ErpCopyButtonProps {
  /** Text to copy when self-managed via internal clipboard hook. */
  value?: string;
  /** Controlled copied state (pair with `onCopy` when managing multiple copy targets via shared `useClipboardCopy`). */
  copied?: boolean;
  /** Custom click handler overriding internal clipboard write. */
  onCopy?: () => void;
  /** Button label; when omitted, renders a compact icon-only button. */
  label?: ReactNode;
  copiedLabel?: ReactNode;
  ariaLabel?: string;
  title?: string;
  variant?: ErpButtonVariant;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  iconClassName?: string;
  disabled?: boolean;
}

/**
 * Reusable copy-to-clipboard button supporting both icon-only triggers and labeled `ErpButton` variants.
 */
export function ErpCopyButton({
  value,
  copied: controlledCopied,
  onCopy,
  label,
  copiedLabel = "Copied",
  ariaLabel,
  title,
  variant = "secondary",
  size = "sm",
  className,
  iconClassName,
  disabled = false,
}: ErpCopyButtonProps) {
  const { copiedTarget, copyText } = useClipboardCopy<"value">();
  const isCopied = controlledCopied ?? copiedTarget === "value";

  function handleClick() {
    if (disabled) return;
    if (onCopy) {
      onCopy();
      return;
    }
    if (value !== undefined) {
      void copyText(value, "value");
    }
  }

  if (label === undefined) {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        aria-label={ariaLabel ?? "Copy to clipboard"}
        title={title}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md p-1 text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-50",
          className,
        )}
      >
        {isCopied ? (
          <Check className={cn("size-3.5 text-positive", iconClassName)} aria-hidden />
        ) : (
          <Copy className={cn("size-3.5", iconClassName)} aria-hidden />
        )}
      </button>
    );
  }

  return (
    <ErpButton
      type="button"
      variant={variant}
      size={size}
      disabled={disabled}
      onClick={handleClick}
      aria-label={ariaLabel}
      title={title}
      className={className}
    >
      {isCopied ? (
        <>
          <Check className={cn("size-3 text-positive", iconClassName)} aria-hidden />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy className={cn("size-3", iconClassName)} aria-hidden />
          <span>{label}</span>
        </>
      )}
    </ErpButton>
  );
}

interface ErpCopyableTextProps {
  value: string;
  ariaLabel?: string;
  className?: string;
  textClassName?: string;
}

/**
 * Inline value paired with a subtle icon-only clipboard copy trigger for Quiet Luxury detail fields.
 */
export function ErpCopyableText({
  value,
  ariaLabel,
  className,
  textClassName,
}: ErpCopyableTextProps) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className={cn("truncate", textClassName)}>{value}</span>
      <ErpCopyButton
        value={value}
        ariaLabel={ariaLabel ?? `Copy ${value}`}
        title={`Copy ${value}`}
        className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
        iconClassName="size-3"
      />
    </span>
  );
}
