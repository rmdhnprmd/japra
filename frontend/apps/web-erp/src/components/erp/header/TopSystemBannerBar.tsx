"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { TopSystemBanner } from "@/lib/workspace/nav/types";

interface TopSystemBannerBarProps {
  banners: TopSystemBanner[];
}

const TONE_CLASSES: Record<TopSystemBanner["tone"], string> = {
  danger: "border-danger-border bg-danger-soft text-danger-ink",
  warning: "border-warning/35 bg-tint-peach text-[var(--tint-ink-peach)]",
  neutral: "border-line bg-surface-2 text-ink",
};

/**
 * Renders at most one primary system banner above the topbar with a "+N more alerts" popover (PRD 02 §5.3).
 */
export function TopSystemBannerBar({ banners }: TopSystemBannerBarProps) {
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const primaryBanner = banners[0] ?? null;
  const extraBanners = banners.slice(1);

  if (!primaryBanner) return null;

  return (
    <div className={`relative border-b px-4 py-2 text-xs ${TONE_CLASSES[primaryBanner.tone]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate sm:whitespace-normal">{primaryBanner.message}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {primaryBanner.ctaLabel && primaryBanner.ctaHref ? (
            <Link
              href={primaryBanner.ctaHref}
              className="rounded-md bg-[var(--banner-chip-bg)] px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-[var(--banner-chip-hover)]"
            >
              {primaryBanner.ctaLabel}
            </Link>
          ) : null}
          {extraBanners.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowAllAlerts((prev) => !prev)}
              className="rounded-full border border-[var(--banner-pill-border)] bg-[var(--banner-pill-bg)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink"
            >
              +{extraBanners.length} more alert{extraBanners.length > 1 ? "s" : ""}
            </button>
          ) : null}
        </div>
      </div>

      {showAllAlerts && extraBanners.length > 0 ? (
        <div className="mt-2 space-y-1.5 border-t border-[var(--banner-pill-border)] pt-2">
          {extraBanners.map((banner, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 text-[11.5px] opacity-90">
              <span>{banner.message}</span>
              {banner.ctaLabel && banner.ctaHref ? (
                <Link href={banner.ctaHref} className="underline">
                  {banner.ctaLabel}
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
