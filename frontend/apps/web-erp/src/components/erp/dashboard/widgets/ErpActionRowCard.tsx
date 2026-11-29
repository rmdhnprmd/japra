"use client";

import { ErpLinkButton } from "../../shared/ErpFormPrimitives";
import type { ErpIconKey } from "../../shared/ErpSolidIcon";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

export interface ErpActionRowItem {
  id: string;
  primary: string;
  secondary?: string;
  value: string;
  toneColorVar?: string;
  progressPct?: number;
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
          <div className="rounded-[14px] border border-line bg-surface-2/35 px-3.5 py-4 text-center font-mono text-[11.5px] text-muted">
            {emptyCaption}
          </div>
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
                  <p className="truncate text-[13px] font-medium text-ink">{item.primary}</p>
                  {item.secondary ? (
                    <p className="truncate font-mono text-[10.5px] text-muted">
                      {item.secondary}
                    </p>
                  ) : null}
                  {typeof item.progressPct === "number" ? (
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.max(4, Math.min(100, item.progressPct))}%`,
                          backgroundColor: item.toneColorVar ?? "var(--erp-coral)",
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[12px] font-medium tabular-nums text-ink">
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
