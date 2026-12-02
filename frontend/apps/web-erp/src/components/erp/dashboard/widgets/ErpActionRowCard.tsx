"use client";

import { cn } from "@/lib/utils";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import type { ErpIconKey } from "../../shared/ui/ErpSolidIcon";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "../../shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "../../shared/ui/ErpStatusBox";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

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
  headerCta = "Show",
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
          <ErpStatusBox
            variant="dashed"
            message={emptyCaption}
            className="rounded-[14px] border-solid bg-surface-2/35 px-3.5 font-mono text-[11.5px]"
          />
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.toneColorVar ?? "var(--accent)" }}
                  aria-hidden
                />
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
                    <div
                      className={cn(
                        "mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-3",
                        item.progressTrackClassName,
                      )}
                    >
                      {item.progressPct > 0 ? (
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(100, item.progressPct))}%`,
                            backgroundColor: item.toneColorVar ?? "var(--erp-coral)",
                          }}
                        />
                      ) : null}
                    </div>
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
                    {item.ctaLabel ?? "Show"}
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
