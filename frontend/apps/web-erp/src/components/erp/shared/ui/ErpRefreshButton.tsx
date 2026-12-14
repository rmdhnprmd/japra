"use client";

import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { ErpButton, type ErpButtonVariant } from "@/components/erp/shared/forms/ErpFormButtons";
import { cn } from "@/lib/utils";

export interface ErpRefreshButtonProps {
  refreshing?: boolean;
  onClick: () => void;
  disabled?: boolean;
  label?: ReactNode;
  variant?: ErpButtonVariant;
  size?: "xs" | "sm" | "md" | "lg";
  rounded?: "lg" | "xl" | "full";
  ariaLabel?: string;
  title?: string;
  className?: string;
}

const ICON_ONLY_SIZE_CLASS: Record<NonNullable<ErpRefreshButtonProps["size"]>, string> = {
  xs: "size-6 px-0",
  sm: "size-8 px-0",
  md: "size-9 px-0",
  lg: "size-10 px-0",
};

/**
 * Standardized workspace toolbar refresh trigger with animated spinner state.
 */
export function ErpRefreshButton({
  refreshing = false,
  onClick,
  disabled,
  label,
  variant = "secondary",
  size = "sm",
  rounded = "lg",
  ariaLabel,
  title,
  className,
}: ErpRefreshButtonProps) {
  const accessibleLabel = ariaLabel ?? "Refresh";

  return (
    <ErpButton
      type="button"
      variant={variant}
      size={size}
      rounded={rounded}
      disabled={disabled ?? refreshing}
      onClick={onClick}
      aria-label={accessibleLabel}
      title={title ?? accessibleLabel}
      className={cn(!label && ICON_ONLY_SIZE_CLASS[size], className)}
    >
      <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
      {label ? <span>{label}</span> : null}
    </ErpButton>
  );
}
