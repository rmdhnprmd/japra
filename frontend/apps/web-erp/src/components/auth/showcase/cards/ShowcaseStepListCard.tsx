import type { CSSProperties } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { cn } from "@/lib/utils";
import { ShowcaseFeatureCard } from "./ShowcaseFeatureCard";

export interface ShowcaseStepItem {
  code: string;
  title: string;
  status: string;
}

interface ShowcaseStepListCardProps {
  eyebrow: string;
  badge: string;
  steps: ReadonlyArray<ShowcaseStepItem>;
  className?: string;
  badgeClassName?: string;
}

/** Numbered checklist HoloCard shared between MFA guard and trial provisioning showcases. */
export function ShowcaseStepListCard({
  eyebrow,
  badge,
  steps,
  className = "w-[82%]",
  badgeClassName = "bg-surface-2 text-muted",
}: ShowcaseStepListCardProps) {
  return (
    <ShowcaseFeatureCard
      eyebrow={eyebrow}
      className={className}
      headerRight={
        <StatusBadge
          tone="surface"
          shape="rounded"
          className={cn("px-1.5 py-0.5 text-[10px]", badgeClassName)}
        >
          {badge}
        </StatusBadge>
      }
    >
      <ul className="mt-3 space-y-2">
        {steps.map((step, index) => (
          <li
            key={step.code}
            className="auth-stagger-item flex items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3 py-2 text-[12px]"
            style={{ "--i": index } as CSSProperties}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="font-mono text-[11px] font-semibold text-accent">{step.code}</span>
              <span className="truncate font-medium text-ink">{step.title}</span>
            </div>
            <span className="shrink-0 font-mono text-[10.5px] font-semibold text-positive">
              {step.status}
            </span>
          </li>
        ))}
      </ul>
    </ShowcaseFeatureCard>
  );
}
