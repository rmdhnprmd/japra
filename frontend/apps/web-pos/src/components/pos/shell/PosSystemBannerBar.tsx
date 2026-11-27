"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export interface PosBannerItem {
  id: string;
  tone: "danger" | "warning" | "positive";
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}

const TONE_CLASSES: Record<PosBannerItem["tone"], string> = {
  danger: "border-danger-border bg-danger-soft text-danger-ink",
  warning: "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]",
  positive: "border-[var(--positive-border)] bg-tint-mint text-[var(--tint-ink-mint)]",
};

/**
 * Consolidated system alert strip (matches ERP TopSystemBannerBar): shows the top-priority
 * operational alert cleanly with an expandable tray for secondary notices.
 */
export function PosSystemBannerBar({ banners }: { banners: PosBannerItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const primary = banners[0] ?? null;
  const extras = banners.slice(1);

  if (!primary) return null;

  const Icon =
    primary.tone === "danger"
      ? XCircle
      : primary.tone === "warning"
        ? AlertTriangle
        : CheckCircle2;

  return (
    <div className={`no-print border-b px-3 py-2 text-xs sm:px-5 ${TONE_CLASSES[primary.tone]}`}>
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="font-medium">{primary.message}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {primary.ctaLabel && primary.ctaHref ? (
            <Link
              href={primary.ctaHref}
              prefetch={false}
              className="rounded-lg bg-[var(--banner-chip-bg)] px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-[var(--banner-chip-hover)]"
            >
              {primary.ctaLabel}
            </Link>
          ) : null}

          {extras.length > 0 ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--banner-pill-border)] bg-[var(--banner-pill-bg)] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink"
            >
              <span>+{extras.length} info</span>
              {expanded ? (
                <ChevronUp className="size-3" aria-hidden />
              ) : (
                <ChevronDown className="size-3" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      </div>

      {expanded && extras.length > 0 ? (
        <div className="mx-auto mt-2 max-w-[1600px] space-y-1.5 border-t border-[var(--banner-pill-border)] pt-2">
          {extras.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>{item.message}</span>
              {item.ctaLabel && item.ctaHref ? (
                <Link href={item.ctaHref} prefetch={false} className="font-semibold underline">
                  {item.ctaLabel}
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
