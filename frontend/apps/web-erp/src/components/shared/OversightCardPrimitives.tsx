import { Info, type LucideIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

export type OversightTone = "warning" | "danger" | "lavender" | "sky";

export const OVERSIGHT_TONE_STYLES: Record<
  OversightTone,
  {
    iconWrap: string;
    badge: string;
    cardRing: string;
    topBar: string;
  }
> = {
  warning: {
    iconWrap: "bg-tint-peach text-[var(--tint-ink-peach)]",
    badge: "bg-tint-peach text-[var(--tint-ink-peach)]",
    cardRing: "ring-warning/[0.12]",
    topBar: "from-warning/50 via-warning to-[var(--erp-lime)]/60",
  },
  danger: {
    iconWrap: "bg-danger-soft text-danger-ink",
    badge: "bg-danger-soft text-danger-ink",
    cardRing: "ring-danger/[0.12]",
    topBar: "from-danger/50 via-danger to-warning/60",
  },
  lavender: {
    iconWrap: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    badge: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    cardRing: "ring-accent/[0.08]",
    topBar: "from-accent/50 via-accent to-[var(--erp-lime)]/60",
  },
  sky: {
    iconWrap: "bg-tint-sky text-[var(--tint-ink-sky)]",
    badge: "bg-tint-sky text-[var(--tint-ink-sky)]",
    cardRing: "ring-[var(--erp-sky)]/[0.12]",
    topBar: "from-[var(--erp-sky)]/50 via-[var(--erp-sky)] to-accent/60",
  },
};

export interface OversightDetailItem {
  label: string;
  value: string;
  mono?: boolean;
  icon?: LucideIcon;
}

interface OversightCardShellProps {
  tone?: OversightTone;
  /**
   * Enables frosted `backdrop-blur-xl` glass. Keep `false` when the card hosts
   * continuous 60fps animations (e.g. GSAP SVG explainers) to avoid full-card
   * GPU blur re-compositing on every frame.
   */
  frosted?: boolean;
  as?: "div" | "section";
  role?: "status" | "alert";
  "aria-live"?: "polite" | "assertive" | "off";
  cardRef?: Ref<HTMLDivElement & HTMLElement>;
  className?: string;
  children: ReactNode;
}

/**
 * Shared oversight / guard card shell with rounded surface, tone ring, and top accent gradient bar.
 */
export function OversightCardShell({
  tone = "lavender",
  frosted = false,
  as = "div",
  role,
  "aria-live": ariaLive,
  cardRef,
  className,
  children,
}: OversightCardShellProps) {
  const toneStyle = OVERSIGHT_TONE_STYLES[tone];
  const Component = as;

  return (
    <Component
      ref={cardRef as Ref<HTMLDivElement>}
      role={role}
      aria-live={ariaLive}
      className={cn(
        "relative mx-auto w-full overflow-hidden rounded-[22px] border border-line shadow-[var(--shadow-card)] ring-1",
        frosted ? "bg-[var(--glass-strong)] backdrop-blur-xl" : "bg-surface",
        toneStyle.cardRing,
        className,
      )}
    >
      <div aria-hidden className={cn("h-1 w-full bg-gradient-to-r", toneStyle.topBar)} />
      {children}
    </Component>
  );
}

interface OversightCardHeaderProps {
  icon: LucideIcon;
  badgeLabel: string;
  title: string;
  tone?: OversightTone;
  withDivider?: boolean;
  headingAs?: "h1" | "h2";
  className?: string;
}

/**
 * Shared oversight card header: tinted icon badge, uppercase mono pill, display heading, and optional hairline divider.
 */
export function OversightCardHeader({
  icon: Icon,
  badgeLabel,
  title,
  tone = "lavender",
  withDivider = true,
  headingAs = "h1",
  className,
}: OversightCardHeaderProps) {
  const toneStyle = OVERSIGHT_TONE_STYLES[tone];
  const Heading = headingAs;

  return (
    <>
      <div className={cn("flex items-start gap-3 pb-5", className)}>
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            toneStyle.iconWrap,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <span
            className={cn(
              "inline-flex rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em]",
              toneStyle.badge,
            )}
          >
            {badgeLabel}
          </span>
          <Heading className="mt-1.5 font-display text-lg font-normal leading-snug tracking-[-0.02em] text-ink sm:text-xl">
            {title}
          </Heading>
        </div>
      </div>

      {withDivider ? (
        <div className="h-px bg-gradient-to-r from-transparent via-line to-transparent" />
      ) : null}
    </>
  );
}

interface OversightDetailListProps {
  items: readonly OversightDetailItem[];
  columns?: 1 | 2;
  truncateValue?: boolean;
  className?: string;
}

/**
 * Shared hairline-divided metadata list used in Auditor Oversight and ERP Guard/Alert cards.
 */
export function OversightDetailList({
  items,
  columns = 1,
  truncateValue = true,
  className,
}: OversightDetailListProps) {
  if (items.length === 0) return null;

  return (
    <dl
      className={cn(
        "grid gap-px overflow-hidden rounded-xl border border-line bg-line",
        columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
        className,
      )}
    >
      {items.map((item) => {
        const ItemIcon = item.icon ?? Info;
        return (
          <div
            key={item.label}
            className="flex items-start gap-2.5 bg-surface-2/80 px-3.5 py-3"
          >
            <ItemIcon className="mt-0.5 size-3.5 shrink-0 text-muted/70" aria-hidden />
            <div className="min-w-0">
              <dt className="text-[10.5px] text-muted">{item.label}</dt>
              <dd
                className={cn(
                  "mt-0.5 font-semibold leading-snug text-ink",
                  truncateValue && "truncate",
                  item.mono && "font-mono text-[11.5px]",
                )}
              >
                {item.value}
              </dd>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

interface OversightNoteBoxProps {
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}

/**
 * Shared muted policy/privacy note container with a leading Lucide icon.
 */
export function OversightNoteBox({
  icon: Icon = Info,
  className,
  children,
}: OversightNoteBoxProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg bg-surface-2/40 px-3 py-2.5 text-[11.5px] text-muted",
        className,
      )}
    >
      <Icon className="mt-px size-3.5 shrink-0 text-muted/60" aria-hidden />
      <p className="leading-relaxed">{children}</p>
    </div>
  );
}
