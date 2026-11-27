"use client";

import { cn } from "@japra/ui";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";

export type PosButtonVariant =
  | "primary"
  | "contrast"
  | "secondary"
  | "danger"
  | "warning"
  | "ghost";
export type PosButtonSize = "sm" | "md" | "lg" | "icon";

export interface PosButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PosButtonVariant;
  size?: PosButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export interface PosLinkButtonProps extends ComponentProps<typeof Link> {
  variant?: PosButtonVariant;
  size?: PosButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<PosButtonVariant, string> = {
  primary:
    "bg-[image:var(--accent-gradient)] text-accent-ink shadow-[0_6px_18px_-6px_rgba(232,93,59,0.52)] hover:brightness-105 active:scale-[0.98]",
  contrast:
    "bg-contrast text-contrast-ink hover:bg-contrast-hover shadow-sm active:scale-[0.98]",
  secondary:
    "border border-line-strong bg-surface-2 text-ink hover:bg-surface-3 active:scale-[0.98]",
  danger:
    "bg-[var(--danger-solid)] text-[var(--danger-solid-ink)] hover:bg-[var(--danger-solid-hover)] active:scale-[0.98]",
  warning:
    "bg-warning text-[var(--warning-ink)] hover:brightness-95 active:scale-[0.98]",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
};

const SIZE_CLASSES: Record<PosButtonSize, string> = {
  sm: "min-h-9 px-3.5 rounded-full text-xs font-semibold gap-1.5",
  md: "min-h-11 px-5 rounded-full text-xs font-semibold gap-2",
  lg: "min-h-12 px-6 rounded-full text-sm font-semibold gap-2",
  icon: "size-11 rounded-full p-0 justify-center",
};

export function posButtonClasses(
  variant: PosButtonVariant = "primary",
  size: PosButtonSize = "md",
  className?: string,
): string {
  return cn(
    "inline-flex cursor-pointer items-center justify-center whitespace-nowrap transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

export const PosButton = forwardRef<HTMLButtonElement, PosButtonProps>(function PosButton(
  {
    variant = "primary",
    size = "md",
    loading = false,
    leftIcon,
    rightIcon,
    disabled,
    className,
    type = "button",
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={posButtonClasses(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : leftIcon}
      {children}
      {rightIcon}
    </button>
  );
});

export function PosLinkButton({
  variant = "primary",
  size = "md",
  leftIcon,
  rightIcon,
  className,
  children,
  ...rest
}: PosLinkButtonProps) {
  return (
    <Link className={posButtonClasses(variant, size, className)} {...rest}>
      {leftIcon}
      {children}
      {rightIcon}
    </Link>
  );
}
