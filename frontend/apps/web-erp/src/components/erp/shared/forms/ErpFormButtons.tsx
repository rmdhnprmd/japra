"use client";

import Link, { type LinkProps } from "next/link";
import type {
  AnchorHTMLAttributes,
  ComponentPropsWithRef,
  ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";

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

export function erpActionButtonClasses({
  variant = "primary",
  size = "md",
  rounded = "lg",
  fullWidth = false,
  disabledOpacity = false,
  minHeight = false,
  className,
}: {
  variant?: ErpButtonVariant;
  size?: ActionSize;
  rounded?: ActionRadius;
  fullWidth?: boolean;
  disabledOpacity?: boolean;
  minHeight?: boolean;
  className?: string;
}) {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-1.5 transition disabled:cursor-not-allowed",
    disabledOpacity && "disabled:opacity-50",
    minHeight && size !== "xs" && rounded !== "full" && "min-h-9",
    ACTION_RADIUS_CLASS[rounded],
    BUTTON_SIZE_CLASS[size],
    BUTTON_VARIANT_CLASS[variant],
    fullWidth && "w-full",
    className,
  );
}

interface ErpButtonProps extends ComponentPropsWithRef<"button"> {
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
      className={erpActionButtonClasses({
        variant,
        size,
        rounded,
        fullWidth,
        disabledOpacity: true,
        className,
      })}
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
      className={erpActionButtonClasses({
        variant,
        size,
        rounded,
        fullWidth,
        minHeight: true,
        className,
      })}
    >
      {children}
    </Link>
  );
}

interface ErpExternalLinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ErpButtonVariant;
  size?: ActionSize;
  rounded?: ActionRadius;
  fullWidth?: boolean;
}

/**
 * Standardized external/download anchor button (`mailto:`, API export, external URL) matching ErpButton variants.
 */
export function ErpExternalLinkButton({
  variant = "primary",
  size = "sm",
  rounded = "lg",
  fullWidth = false,
  className,
  children,
  ...props
}: ErpExternalLinkButtonProps) {
  return (
    <a
      {...props}
      className={erpActionButtonClasses({
        variant,
        size,
        rounded,
        fullWidth,
        className,
      })}
    >
      {children}
    </a>
  );
}

type ErpToolbarPillButtonProps = Omit<ErpButtonProps, "variant" | "size" | "rounded">;

/**
 * Glass-surface pill button for secondary sheet toolbar actions (e.g. Refresh, Export).
 */
export function ErpToolbarPillButton({
  className,
  children,
  ...props
}: ErpToolbarPillButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      rounded="full"
      {...props}
      className={cn(
        "h-9 border-line/80 bg-surface/85 px-3.5 shadow-xs backdrop-blur-sm hover:-translate-y-px hover:border-line-strong hover:bg-surface",
        className,
      )}
    >
      {children}
    </ErpButton>
  );
}

const ERP_CTA_PILL_BASE_CLASS =
  "h-9 shrink-0 gap-2 whitespace-nowrap pr-4 shadow-[0_8px_20px_-10px_rgba(17,18,21,0.55)] hover:-translate-y-px hover:bg-[var(--cta-hover)] hover:opacity-100 active:translate-y-0";

function ErpCtaPillIconBadge({ icon }: { icon?: ReactNode }) {
  return (
    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--erp-lime)] text-[var(--erp-lime-ink)]">
      {icon ?? <ErpSolidIcon name="plus" solid={false} className="size-3.5" />}
    </span>
  );
}

interface ErpCtaPillButtonProps extends Omit<ErpButtonProps, "variant" | "size" | "rounded"> {
  icon?: ReactNode;
  hideIcon?: boolean;
}

/**
 * Primary dark pill CTA button with a lime circular icon badge for sheet toolbars and page headers.
 */
export function ErpCtaPillButton({
  icon,
  hideIcon = false,
  className,
  children,
  ...props
}: ErpCtaPillButtonProps) {
  return (
    <ErpButton
      variant="cta"
      size="sm"
      rounded="full"
      {...props}
      className={cn(ERP_CTA_PILL_BASE_CLASS, hideIcon ? "pl-4" : "pl-2", className)}
    >
      {!hideIcon ? <ErpCtaPillIconBadge icon={icon} /> : null}
      {children}
    </ErpButton>
  );
}

interface ErpCtaPillLinkProps extends Omit<ErpLinkButtonProps, "variant" | "size" | "rounded"> {
  icon?: ReactNode;
  hideIcon?: boolean;
}

/**
 * Primary dark pill CTA link with a lime circular icon badge for module page headers.
 */
export function ErpCtaPillLink({
  icon,
  hideIcon = false,
  className,
  children,
  ...props
}: ErpCtaPillLinkProps) {
  return (
    <ErpLinkButton
      variant="cta"
      size="sm"
      rounded="full"
      {...props}
      className={cn(ERP_CTA_PILL_BASE_CLASS, hideIcon ? "pl-4" : "pl-2", className)}
    >
      {!hideIcon ? <ErpCtaPillIconBadge icon={icon} /> : null}
      {children}
    </ErpLinkButton>
  );
}

export type ErpTextActionTone = "accent" | "muted" | "danger";

const TEXT_ACTION_TONE_CLASS: Record<ErpTextActionTone, string> = {
  accent: "text-accent hover:underline",
  muted: "text-muted hover:text-ink",
  danger: "text-danger-ink hover:underline",
};

interface ErpTextActionButtonProps extends ComponentPropsWithRef<"button"> {
  tone?: ErpTextActionTone;
}

/**
 * Lightweight inline text action button for field labelAction slots and compact inline triggers.
 */
export function ErpTextActionButton({
  tone = "accent",
  type = "button",
  className,
  children,
  ...props
}: ErpTextActionButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        "cursor-pointer text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50",
        TEXT_ACTION_TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Full-width dashed button for adding new entry lines or rows inside ERP forms.
 */
export function ErpDashedAddButton({
  type = "button",
  className,
  children,
  ...props
}: ComponentPropsWithRef<"button">) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        "flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong/70 py-2 text-xs font-medium text-muted transition hover:border-accent/60 hover:bg-bg/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}
