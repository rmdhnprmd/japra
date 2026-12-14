"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import type { TopSystemBanner } from "@/lib/workspace/nav/types";

interface TopSystemBannerBarProps {
  banners: TopSystemBanner[];
}

/**
 * Renders at most one primary system banner above the topbar with a "+N more alerts" toggle (PRD 02 §5.3).
 */
export function TopSystemBannerBar({ banners }: TopSystemBannerBarProps) {
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const primaryBanner = banners[0] ?? null;
  const extraBanners = banners.slice(1);

  if (!primaryBanner) return null;

  return (
    <ErpBanner
      tone={primaryBanner.tone}
      variant="strip"
      animate={false}
      icon={<AlertTriangle className="size-3.5" aria-hidden />}
      actions={
        <>
          {primaryBanner.ctaLabel && primaryBanner.ctaHref ? (
            <ErpLinkButton
              href={primaryBanner.ctaHref}
              variant="secondary"
              size="xs"
              rounded="lg"
              className="min-h-0 px-2.5 py-1 text-[11px]"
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
              className="border border-line bg-surface/80 font-mono text-[10.5px] font-medium text-ink hover:bg-surface-2"
            >
              +{extraBanners.length} more alert{extraBanners.length > 1 ? "s" : ""}
            </ErpButton>
          ) : null}
        </>
      }
    >
      <p className="truncate sm:whitespace-normal">{primaryBanner.message}</p>

      {showAllAlerts && extraBanners.length > 0 ? (
        <div className="mt-2 space-y-1.5 border-t border-line/80 pt-2">
          {extraBanners.map((banner, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 text-[11.5px] font-normal text-muted"
            >
              <span className="text-ink/90">{banner.message}</span>
              {banner.ctaLabel && banner.ctaHref ? (
                <Link
                  href={banner.ctaHref}
                  className="shrink-0 font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-accent"
                >
                  {banner.ctaLabel}
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </ErpBanner>
  );
}
