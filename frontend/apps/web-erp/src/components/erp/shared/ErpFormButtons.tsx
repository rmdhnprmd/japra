"use client";

import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ActionRadius = "lg" | "xl" | "full";
type ActionSize = "xs" | "sm" | "md" | "lg";

const ACTION_RADIUS_CLASS: Record<ActionRadius, string> = {
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

export type ErpButtonVariant =
  | "primary"
  | "cta"
  | "secondary"
  | "surface"
  | "danger"
  | "positive"
  | "warning"
  | "ghost";

const BUTTON_VARIANT_CLASS: Record<ErpButtonVariant, string> = {
  primary: "bg-accent font-semibold text-accent-ink hover:opacity-90",
  cta: "bg-[var(--cta-bg)] font-semibold text-[var(--cta-ink)] hover:opacity-90",
  secondary: "border border-line-strong bg-bg font-medium text-ink hover:border-accent hover:bg-surface-2",
  surface: "border border-line bg-surface-2 font-medium text-ink hover:border-line-strong hover:bg-surface-3",
  danger: "border border-danger-border bg-danger-soft font-semibold text-danger-ink hover:opacity-90",
  positive: "bg-positive font-semibold text-white hover:opacity-90",
  warning: "bg-warning font-semibold text-white hover:opacity-90",
  ghost: "font-medium text-muted hover:bg-surface-2 hover:text-ink",
};

const BUTTON_SIZE_CLASS: Record<ActionSize, string> = {
  xs: "px-2.5 py-0.5 text-[11px]",
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-xs",
  lg: "px-4 py-2.5 text-xs",
};

interface ErpButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ErpButtonVariant;
  size?: ActionSize;
  rounded?: ActionRadius;
  fullWidth?: boolean;
}

/**
 * Standardized ERP action button aligned with theme CTA, accent, and semantic status tokens.
 */
export function ErpButton({
  variant = "primary",
  size = "md",
  rounded = "lg",
  fullWidth = false,
  type = "button",
  className,
  children,
  ...props
}: ErpButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50",
        ACTION_RADIUS_CLASS[rounded],
        BUTTON_SIZE_CLASS[size],
        BUTTON_VARIANT_CLASS[variant],
        fullWidth && "w-full",
        className,
      )}
    >
      {children}
    </button>
  );
}

interface ErpLinkButtonProps
  extends Omit<LinkProps, "className">,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps | "className"> {
  variant?: ErpButtonVariant;
  size?: ActionSize;
  rounded?: ActionRadius;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Standardized ERP navigation button rendered as a Next.js Link with matching ErpButton variants.
 */
export function ErpLinkButton({
  variant = "primary",
  size = "md",
  rounded = "xl",
  fullWidth = false,
  className,
  children,
  ...props
}: ErpLinkButtonProps) {
  return (
    <Link
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 transition",
        size !== "xs" && rounded !== "full" && "min-h-9",
        ACTION_RADIUS_CLASS[rounded],
        BUTTON_SIZE_CLASS[size],
        BUTTON_VARIANT_CLASS[variant],
        fullWidth && "w-full",
        className,
      )}
    >
      {children}
    </Link>
  );
}
