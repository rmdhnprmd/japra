import type { CSSProperties, ReactNode } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { HoloCard } from "@/components/ui/HoloCard";
import { cn } from "@/lib/utils";

interface ShowcaseStatusCardProps {
  title: string;
  badge: string;
  titleClassName?: string;
  badgeClassName?: string;
  listClassName?: string;
  children: ReactNode;
}

export function ShowcaseStatusCard({
  title,
  badge,
  titleClassName,
  badgeClassName,
  listClassName,
  children,
}: ShowcaseStatusCardProps) {
  return (
    <HoloCard
      className="auth-card-enter-delayed relative z-10 ml-auto w-[86%]"
      surfaceClassName="shadow-[var(--shadow-glass)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
        <span className={cn("text-[13px] font-semibold text-ink", titleClassName)}>
          {title}
        </span>
        <StatusBadge tone="mint" mono={false} className={cn("text-[11px]", badgeClassName)}>
          {badge}
        </StatusBadge>
      </div>
      <ul className={cn("mt-3 space-y-2", listClassName)}>{children}</ul>
    </HoloCard>
  );
}

interface ShowcaseKeyValueRowProps {
  index: number;
  label: string;
  value: string;
  labelClassName?: string;
  rowClassName?: string;
  valueClassName?: string;
}

/** Staggered monospace key-value row shared inside ShowcaseStatusCard variants. */
export function ShowcaseKeyValueRow({
  index,
  label,
  value,
  labelClassName,
  rowClassName,
  valueClassName,
}: ShowcaseKeyValueRowProps) {
  return (
    <li
      className={cn("auth-stagger-item flex items-baseline gap-3 text-[12px]", rowClassName)}
      style={{ "--i": index } as CSSProperties}
    >
      <span
        className={cn(
          "shrink-0 font-mono text-[10.5px] font-semibold text-muted",
          labelClassName,
        )}
      >
        {label}
      </span>
      <span className={cn("text-ink", valueClassName)}>{value}</span>
    </li>
  );
}
