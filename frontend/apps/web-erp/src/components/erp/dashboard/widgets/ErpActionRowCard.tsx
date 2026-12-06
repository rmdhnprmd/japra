"use client";

import { cn } from "@/lib/utils";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import type { ErpIconKey } from "../../shared/ui/ErpSolidIcon";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

export interface ErpActionRowItem {
  id: string;
  primary: string;
  secondary?: string;
  value: string;
  valueClassName?: string;
  statusLabel?: string;
  statusTone?: ErpStatusBadgeTone;
  toneColorVar?: string;
  progressPct?: number;
  progressTrackClassName?: string;
  href?: string;
  ctaLabel?: string;
}

interface ErpActionRowCardProps {
  title: string;
  icon: ErpIconKey;
  iconToneClass?: string;
  count?: number;
  headerHref?: string;
  headerCta?: string;
  items: ErpActionRowItem[];
  emptyCaption: string;
}

export function ErpActionRowCard({
  title,
  icon,
  iconToneClass = "bg-tint-lavender text-[var(--tint-ink-lavender)]",
  count,
  headerHref,
  headerCta = "View",
  items,
  emptyCaption,
}: ErpActionRowCardProps) {
  return (
    <ErpBentoCard
      title={title}
      icon={icon}
      iconToneClass={iconToneClass}
      badge={typeof count === "number" ? <ErpTonePill className="px-2">{count}</ErpTonePill> : null}
      headerHref={headerHref}
      headerCta={headerCta}
    >
      <div className="mt-4 space-y-2">
        {items.length === 0 ? (
          <ErpQueueEmpty message={emptyCaption} />
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <ErpLegendDot color={item.toneColorVar ?? "var(--accent)"} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-[13px] font-medium text-ink">{item.primary}</p>
                    {item.statusLabel ? (
                      <ErpStatusBadge tone={item.statusTone ?? "neutral"} className="shrink-0 px-2">
                        {item.statusLabel}
                      </ErpStatusBadge>
                    ) : null}
                  </div>
                  {item.secondary ? (
                    <p className="truncate font-mono text-[10.5px] text-muted">
                      {item.secondary}
                    </p>
                  ) : null}
                  {typeof item.progressPct === "number" ? (
                    <ErpProgressBar
                      value={item.progressPct}
                      minVisiblePercent={4}
                      height="xs"
                      trackTone="heatmap"
                      barColor={item.toneColorVar ?? "var(--erp-coral)"}
                      hideEmptyFill
                      barClassName="duration-500 ease-out"
                      className={cn("mt-1.5", item.progressTrackClassName)}
                    />
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={cn(
                    "font-mono text-[12px] font-medium tabular-nums text-ink",
                    item.valueClassName,
                  )}
                >
                  {item.value}
                </span>
                {item.href ? (
                  <ErpLinkButton
                    href={item.href}
                    variant="surface"
                    size="xs"
                    rounded="full"
                    className="bg-surface"
                  >
                    {item.ctaLabel ?? "View"}
                  </ErpLinkButton>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </ErpBentoCard>
  );
}
