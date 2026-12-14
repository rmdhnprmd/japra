"use client";

import {
  Armchair,
  BookOpen,
  Car,
  Coffee,
  Croissant,
  CupSoda,
  Gem,
  HeartPulse,
  Laptop,
  Package,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  UtensilsCrossed,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useState } from "react";
import { cn } from "../index";
import {
  extractProductInitials,
  getCategoryPreset,
  type ProductCategoryIconKey,
} from "./categoryPresets";

const ICON_BY_KEY: Record<ProductCategoryIconKey, LucideIcon> = {
  food: UtensilsCrossed,
  drink: CupSoda,
  coffee: Coffee,
  bakery: Croissant,
  grocery: ShoppingBasket,
  retail: ShoppingBag,
  service: Sparkles,
  general: Package,
  electronics: Laptop,
  fashion: Shirt,
  beauty: Gem,
  health: HeartPulse,
  home: Armchair,
  hardware: Wrench,
  automotive: Car,
  stationery: BookOpen,
};

export function CategoryPresetIcon({
  iconKey,
  className,
  color,
}: {
  iconKey?: string | null;
  className?: string;
  color?: string;
}) {
  const preset = getCategoryPreset(iconKey);
  const Icon = ICON_BY_KEY[preset.key];
  return (
    <Icon
      className={cn("size-5", className)}
      style={{ color: color ?? preset.accentColor }}
      aria-hidden
    />
  );
}

export function ProductImagePlaceholder({
  iconKey,
  name,
  categoryLabel,
  size = "card",
  className,
}: {
  iconKey?: string | null;
  name: string;
  categoryLabel?: string | null;
  size?: "card" | "thumb";
  className?: string;
}) {
  const preset = getCategoryPreset(iconKey);
  const initials = extractProductInitials(name);

  if (size === "thumb") {
    return (
      <div
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-surface-2",
          className,
        )}
        aria-hidden
      >
        <div
          className="pointer-events-none absolute inset-0 dark:opacity-25"
          style={{ backgroundImage: preset.gradient }}
        />
        <CategoryPresetIcon iconKey={preset.key} className="relative z-10 size-5" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-surface-2 select-none",
        className,
      )}
      aria-hidden
    >
      <div
        className="pointer-events-none absolute inset-0 dark:opacity-25"
        style={{ backgroundImage: preset.gradient }}
      />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.08]"
        viewBox="0 0 320 240"
        fill="none"
      >
        <circle cx="268" cy="40" r="82" stroke={preset.accentColor} strokeWidth="2" />
        <circle cx="268" cy="40" r="52" stroke={preset.accentColor} strokeWidth="1.5" />
        <circle cx="48" cy="204" r="64" stroke={preset.accentColor} strokeWidth="1.5" />
      </svg>

      <div className="relative z-10 flex size-12 items-center justify-center rounded-2xl bg-white/80 shadow-sm backdrop-blur-xs dark:bg-surface-3/90">
        <CategoryPresetIcon iconKey={preset.key} className="size-6" />
      </div>

      <span
        className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-full bg-[var(--pill-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-[#161413] shadow-2xs dark:border dark:border-white/10 dark:bg-surface-3/95 dark:text-ink"
        style={{ "--pill-bg": preset.pillBg } as CSSProperties}
      >
        <span>{initials}</span>
        {categoryLabel ? (
          <span className="max-w-[96px] truncate font-sans font-medium opacity-75">
            · {categoryLabel}
          </span>
        ) : null}
      </span>
    </div>
  );
}

export function ProductThumbnail({
  imageDataUrl,
  iconKey,
  name,
  categoryLabel,
  size = "card",
  className,
  imgClassName,
}: {
  imageDataUrl?: string | null;
  iconKey?: string | null;
  name: string;
  categoryLabel?: string | null;
  size?: "card" | "thumb";
  className?: string;
  imgClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const canShowImg = Boolean(imageDataUrl) && failedSrc !== imageDataUrl;

  if (!canShowImg) {
    return (
      <ProductImagePlaceholder
        iconKey={iconKey}
        name={name}
        categoryLabel={categoryLabel}
        size={size}
        className={className}
      />
    );
  }

  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden",
        size === "thumb" ? "rounded-xl" : "rounded-xl",
        className,
      )}
    >
      <img
        src={imageDataUrl ?? undefined}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(imageDataUrl ?? null)}
        className={cn("h-full w-full object-cover", imgClassName)}
      />
    </div>
  );
}
