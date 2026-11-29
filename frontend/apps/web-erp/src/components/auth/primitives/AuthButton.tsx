"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type AuthButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "link";
export type AuthButtonSize = "xs" | "sm" | "md" | "lg" | "icon";

const VARIANT_CLASSES: Record<AuthButtonVariant, string> = {
  primary:
    "bg-[var(--cta-bg)] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] hover:bg-[var(--cta-hover)] disabled:opacity-60",
  secondary:
    "border border-line-strong bg-surface font-medium text-ink hover:bg-surface-2 disabled:opacity-50",
  danger: "bg-danger font-semibold text-white hover:opacity-90 disabled:opacity-60",
  ghost: "font-medium text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50",
  link: "font-medium text-accent hover:underline disabled:opacity-50",
};

const SIZE_CLASSES: Record<AuthButtonSize, string> = {
  xs: "h-auto px-0 py-0 text-[12px]",
  sm: "min-h-9 px-2.5 text-[12.5px]",
  md: "min-h-10 px-3.5 text-[12.5px]",
  lg: "h-11 px-4 text-[13.5px]",
  icon: "size-6 p-0",
};

export function authButtonClass({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: AuthButtonVariant;
  size?: AuthButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors",
    size === "icon" ? "rounded" : "rounded-lg",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth && "w-full",
    className,
  );
}

interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AuthButtonVariant;
  size?: AuthButtonSize;
  fullWidth?: boolean;
}

/** Shared button primitive for primary, secondary, danger, ghost, and inline link actions in auth flows. */
export function AuthButton({
  variant = "secondary",
  size = "md",
  fullWidth = false,
  type = "button",
  className,
  children,
  ...rest
}: AuthButtonProps) {
  return (
    <button
      type={type}
      className={authButtonClass({ variant, size, fullWidth, className })}
      {...rest}
    >
      {children}
    </button>
  );
}

interface AuthLinkButtonProps {
  href: string;
  external?: boolean;
  variant?: AuthButtonVariant;
  size?: AuthButtonSize;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

/** Shared anchor/Next Link primitive styled identically to AuthButton. */
export function AuthLinkButton({
  href,
  external = false,
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
  children,
}: AuthLinkButtonProps) {
  const classes = authButtonClass({ variant, size, fullWidth, className });

  if (external) {
    return (
      <a href={href} className={classes}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
