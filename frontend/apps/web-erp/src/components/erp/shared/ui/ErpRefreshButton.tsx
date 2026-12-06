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
  className?: string;
}

/**
 * Standardized workspace toolbar refresh trigger with animated spinner state.
 */
export function ErpRefreshButton({
  refreshing = false,
  onClick,
  disabled,
  label = "Refresh",
  variant = "secondary",
  size = "sm",
  rounded = "lg",
  ariaLabel,
  className,
}: ErpRefreshButtonProps) {
  return (
    <ErpButton
      type="button"
      variant={variant}
      size={size}
      rounded={rounded}
      disabled={disabled ?? refreshing}
      onClick={onClick}
      aria-label={ariaLabel}
      className={className}
    >
      <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
      {label ? <span>{label}</span> : null}
    </ErpButton>
  );
}
