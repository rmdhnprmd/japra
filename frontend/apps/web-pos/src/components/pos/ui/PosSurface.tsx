import { cn } from "@japra/ui";
import { Loader2 } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

export type PosBadgeTone = "neutral" | "positive" | "warning" | "danger" | "info";

const BADGE_TONES: Record<PosBadgeTone, string> = {
  neutral: "border-line bg-surface-2 text-muted",
  positive: "border-[var(--positive-border)] bg-tint-mint text-[var(--tint-ink-mint)]",
  warning: "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]",
  danger: "border-danger-border bg-danger-soft text-danger-ink",
  info: "border-[var(--timezone-border)] bg-[var(--timezone-bg)] text-[var(--timezone-ink)]",
};

interface PosBadgeProps {
  tone?: PosBadgeTone;
  icon?: ReactNode;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}

export function PosBadge({
  tone = "neutral",
  icon,
  mono = true,
  className,
  children,
}: PosBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        mono && "font-mono tabular-nums",
        BADGE_TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

interface PosCardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: "none" | "sm" | "md" | "lg";
}

const CARD_PADDING = {
  none: "",
  sm: "p-3.5",
  md: "p-5",
  lg: "p-6",
};

export function PosCard({ padding = "md", className, children, ...rest }: PosCardProps) {
  return (
    <div
      className={cn(
        "rounded-[var(--r-card)] border border-line bg-surface shadow-[var(--shadow-card)]",
        CARD_PADDING[padding],
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

interface PosPageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PosPageHeader({ eyebrow, title, description, actions }: PosPageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        {eyebrow ? (
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-text">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
          {title}
        </h1>
        {description ? <p className="text-xs leading-relaxed text-muted sm:text-sm">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

interface PosStatCardProps {
  label: string;
  value: ReactNode;
  sublabel?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "positive" | "warning" | "danger";
}

const STAT_TONES = {
  default: "text-ink",
  positive: "text-positive",
  warning: "text-warning",
  danger: "text-danger",
};

export function PosStatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "default",
}: PosStatCardProps) {
  return (
    <PosCard padding="md" className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className={cn("font-display text-2xl font-bold tracking-tight tabular-nums", STAT_TONES[tone])}>
          {value}
        </p>
        {sublabel ? <p className="text-xs text-muted">{sublabel}</p> : null}
      </div>
      {icon ? (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface-2 text-muted">
          {icon}
        </div>
      ) : null}
    </PosCard>
  );
}

interface PosEmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

export function PosEmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: PosEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--r-card)] border border-line bg-surface text-center shadow-[var(--shadow-card)]",
        compact ? "px-4 py-8" : "px-6 py-12",
      )}
    >
      {icon ? (
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-accent-border/40 bg-accent-soft text-accent-text">
          {icon}
        </div>
      ) : null}
      <p className="font-display text-sm font-bold text-ink sm:text-base">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

interface PosLoadingCardProps {
  title: string;
  subtitle?: string;
  className?: string;
}

/** Shared centered loading status card used during POS session bootstrap and login probing. */
export function PosLoadingCard({ title, subtitle, className }: PosLoadingCardProps) {
  return (
    <PosCard
      role="status"
      aria-live="polite"
      padding="lg"
      className={cn("flex flex-col items-center gap-3 text-center", className)}
    >
      <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
      <p className="text-sm font-medium text-ink">{title}</p>
      {subtitle ? <p className="font-mono text-xs text-muted">{subtitle}</p> : null}
    </PosCard>
  );
}
