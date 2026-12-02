"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import type { TopSystemBanner } from "@/lib/workspace/nav/types";

interface TopSystemBannerBarProps {
  banners: TopSystemBanner[];
}

/**
 * Renders at most one primary system banner above the topbar with a "+N more alerts" popover (PRD 02 §5.3).
 */
export function TopSystemBannerBar({ banners }: TopSystemBannerBarProps) {
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const primaryBanner = banners[0] ?? null;
  const extraBanners = banners.slice(1);

  if (!primaryBanner) return null;

  return (
    <ErpCallout
      tone={primaryBanner.tone}
      size="strip"
      className={primaryBanner.tone === "neutral" ? "relative text-ink" : "relative"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate sm:whitespace-normal">{primaryBanner.message}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {primaryBanner.ctaLabel && primaryBanner.ctaHref ? (
            <ErpLinkButton
              href={primaryBanner.ctaHref}
              variant="ghost"
              size="xs"
              className="rounded-md bg-[var(--banner-chip-bg)] py-1 font-semibold text-ink hover:bg-[var(--banner-chip-hover)] hover:text-ink"
            >
              {primaryBanner.ctaLabel}
            </ErpLinkButton>
          ) : null}
          {extraBanners.length > 0 ? (
            <ErpButton
              variant="ghost"
              size="xs"
              rounded="full"
              onClick={() => setShowAllAlerts((prev) => !prev)}
              className="border border-[var(--banner-pill-border)] bg-[var(--banner-pill-bg)] font-mono text-[10.5px] font-semibold text-ink hover:bg-[var(--banner-pill-bg)] hover:opacity-90"
            >
              +{extraBanners.length} more alert{extraBanners.length > 1 ? "s" : ""}
            </ErpButton>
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
    </ErpCallout>
  );
}
