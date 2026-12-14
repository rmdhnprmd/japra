"use client";

import { PLAN_BADGE_LABELS, type PlanBadgeTier } from "@/lib/docs/plans";
import type { DocsLocale } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";

interface PlanTierBadgeProps {
  tier: PlanBadgeTier;
  surface?: "light" | "dark";
  size?: "xs" | "sm";
  hoverInvert?: boolean;
  prefixPlus?: boolean;
  addonPrefix?: boolean;
  compact?: boolean;
  locale?: DocsLocale;
  title?: string;
}

const SURFACE_CLASSES: Record<
  "light" | "dark",
  Record<PlanBadgeTier, { base: string; hover: string }>
> = {
  light: {
    all: {
      base: "border-[#121314]/25 bg-[#f8fcfd]/60 text-[#2c3239]",
      hover:
        "group-hover:border-[#afb8c2]/40 group-hover:bg-transparent group-hover:text-[#afb8c2]",
    },
    "business-plus": {
      base: "border-[#121314]/35 bg-[#d591fe]/35 font-medium text-[#121314]",
      hover:
        "group-hover:border-[#d591fe]/60 group-hover:bg-[#d591fe]/15 group-hover:text-[#d591fe]",
    },
    enterprise: {
      base: "border-[#121314] bg-[#121314] font-medium text-[#f8fcfd]",
      hover:
        "group-hover:border-[#f8fcfd]/60 group-hover:bg-[#f8fcfd] group-hover:text-[#121314]",
    },
  },
  dark: {
    all: {
      base: "border-[rgba(175,184,194,0.3)] bg-transparent text-[#afb8c2]",
      hover: "",
    },
    "business-plus": {
      base: "border-[#d591fe]/55 bg-[#d591fe]/15 font-medium text-[#d591fe]",
      hover: "",
    },
    enterprise: {
      base: "border-[#f8fcfd]/55 bg-[#f8fcfd]/12 font-medium text-[#f8fcfd]",
      hover: "",
    },
  },
};

const SIZE_CLASSES: Record<"xs" | "sm", string> = {
  xs: "px-1.5 py-0.5 text-[9.5px] leading-none tracking-[0.06em]",
  sm: "px-2 py-0.5 text-[10.5px] leading-tight tracking-[0.06em]",
};

export function PlanTierBadge({
  tier,
  surface = "light",
  size = "sm",
  hoverInvert = false,
  prefixPlus = false,
  addonPrefix = false,
  compact = false,
  locale: localeProp,
  title,
}: PlanTierBadgeProps) {
  const { locale: contextLocale } = useDocsLocale();
  const resolvedLocale = localeProp ?? contextLocale;
  const meta = PLAN_BADGE_LABELS[tier][resolvedLocale];
  const baseLabel = compact ? meta.compact : meta.full;
  const displayLabel = addonPrefix
    ? `Add-on · ${baseLabel}`
    : prefixPlus
      ? `+ ${baseLabel}`
      : baseLabel;

  const palette = SURFACE_CLASSES[surface][tier];
  const colorClasses =
    hoverInvert && palette.hover
      ? `${palette.base} transition-colors ${palette.hover}`
      : palette.base;

  return (
    <span
      title={title ?? meta.title}
      className={`inline-flex shrink-0 items-center border font-mono uppercase not-italic whitespace-nowrap ${SIZE_CLASSES[size]} ${colorClasses}`}
    >
      {displayLabel}
    </span>
  );
}
