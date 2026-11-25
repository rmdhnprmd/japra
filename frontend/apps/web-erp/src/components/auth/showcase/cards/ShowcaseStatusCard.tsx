import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { HoloCard } from "@/components/ui/HoloCard";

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
        <span
          className={cn(
            "rounded-full bg-tint-mint px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tint-ink-mint)]",
            badgeClassName,
          )}
        >
          {badge}
        </span>
      </div>
      <ul className={cn("mt-3 space-y-2", listClassName)}>{children}</ul>
    </HoloCard>
  );
}

