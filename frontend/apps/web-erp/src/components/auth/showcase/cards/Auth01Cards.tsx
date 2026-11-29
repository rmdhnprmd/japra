import type { CSSProperties } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { cn } from "@/lib/utils";
import { AUTH01_TIMELINE } from "../showcaseData";
import { AnimatedRevenueValue } from "./AnimatedRevenueValue";
import { RevenueSparkline } from "./RevenueSparkline";
import { ShowcaseFeatureCard } from "./ShowcaseFeatureCard";
import { ShowcaseStatusCard } from "./ShowcaseStatusCard";

const REVENUE_TARGET_IDR = 1_480_000_000;

export function Auth01Cards() {
  return (
    <>
      <ShowcaseFeatureCard
        eyebrow="CONSOLIDATED REVENUE · 30D"
        headerRight={
          <div className="flex items-center gap-3 font-mono text-[10px]">
            <span className="inline-flex items-center gap-1 text-ink">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              30d
            </span>
            <span className="inline-flex items-center gap-1 text-muted">
              <span className="size-1.5 rounded-full bg-line-strong" aria-hidden />
              prior
            </span>
          </div>
        }
      >
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <AnimatedRevenueValue target={REVENUE_TARGET_IDR} />
          <StatusBadge tone="mint" className="auth-kpi-badge px-2 text-[11px]">
            +18.4%
          </StatusBadge>
        </div>
        <RevenueSparkline />
      </ShowcaseFeatureCard>

      <ShowcaseStatusCard
        title="APR-2291 · Multi-Branch Approval"
        badge="Approved"
        listClassName="space-y-2.5"
      >
        {AUTH01_TIMELINE.map((item, index) => (
          <li
            key={item.time}
            className="auth-stagger-item flex items-center gap-2.5 text-[12px]"
            style={{ "--i": index } as CSSProperties}
          >
            <span className={cn("size-1.5 shrink-0 rounded-full", item.dot)} aria-hidden />
            <span className="font-mono text-[11px] text-muted tabular">{item.time}</span>
            <span className="text-ink">{item.text}</span>
          </li>
        ))}
      </ShowcaseStatusCard>
    </>
  );
}
