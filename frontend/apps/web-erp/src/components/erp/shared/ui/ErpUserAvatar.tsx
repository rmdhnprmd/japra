"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { extractInitials } from "@/lib/workspace/formatters";

const AVATAR_SIZE_CLASSES = {
  xs: "size-5 text-[8.5px]",
  sm: "size-8 text-[10.5px]",
  md: "size-9 text-[11px]",
  lg: "size-16 text-base",
} as const;

const AVATAR_IMAGE_BORDER: Record<keyof typeof AVATAR_SIZE_CLASSES, string> = {
  xs: "border-line",
  sm: "border-line",
  md: "border-line",
  lg: "border-line-strong",
};

interface ErpUserAvatarProps {
  src?: string | null;
  name: string;
  alt?: string;
  size?: keyof typeof AVATAR_SIZE_CLASSES;
  showFallback?: boolean;
  className?: string;
}

/**
 * Circular user avatar rendering a profile photo or two-letter initials fallback.
 */
export function ErpUserAvatar({
  src,
  name,
  alt,
  size = "md",
  showFallback = true,
  className,
}: ErpUserAvatarProps) {
  const sizeClass = AVATAR_SIZE_CLASSES[size];

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt ?? name}
        className={cn(
          "shrink-0 rounded-full border object-cover",
          sizeClass,
          AVATAR_IMAGE_BORDER[size],
          className,
        )}
      />
    );
  }

  if (!showFallback) {
    return null;
  }

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-[var(--cta-bg)] font-mono font-semibold text-[var(--cta-ink)]",
        sizeClass,
        className,
      )}
    >
      {extractInitials(name, { pairStrategy: "first-last" })}
    </span>
  );
}

export interface ErpUserCellProps {
  src?: string | null;
  name: string;
  /** Optional name used for avatar alt text and initials fallback when different from `name`. */
  avatarName?: string;
  nameBadge?: ReactNode;
  subtitle?: ReactNode;
  size?: keyof typeof AVATAR_SIZE_CLASSES;
  /** `"stacked"` renders a multi-line table cell; `"inline"` renders a compact single-line badge (e.g. mobile card footer/header). */
  layout?: "stacked" | "inline";
  showAvatar?: boolean;
  showFallback?: boolean;
  nameClassName?: string;
  subtitleClassName?: string;
  title?: string;
  className?: string;
}

/**
 * Standardized table/list user cell pairing an optional ErpUserAvatar with a primary name and subtitle.
 */
export function ErpUserCell({
  src,
  name,
  avatarName,
  nameBadge,
  subtitle,
  size,
  layout = "stacked",
  showAvatar = true,
  showFallback = true,
  nameClassName,
  subtitleClassName,
  title,
  className,
}: ErpUserCellProps) {
  const resolvedSize = size ?? (layout === "inline" ? "xs" : "sm");
  const resolvedAvatarName = avatarName ?? name;

  if (layout === "inline") {
    return (
      <div
        title={title}
        className={cn("inline-flex min-w-0 items-center gap-1.5 text-[11px] text-muted", className)}
      >
        {showAvatar ? (
          <ErpUserAvatar
            src={src}
            name={resolvedAvatarName}
            size={resolvedSize}
            showFallback={showFallback}
          />
        ) : null}
        <span className={cn("truncate font-medium text-ink", nameClassName)}>{name}</span>
        {nameBadge}
        {subtitle ? (
          <span className={cn("shrink-0 font-mono text-[10px] text-muted", subtitleClassName)}>
            · {subtitle}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div title={title} className={cn("flex items-center gap-2.5", className)}>
      {showAvatar ? (
        <ErpUserAvatar
          src={src}
          name={resolvedAvatarName}
          size={resolvedSize}
          showFallback={showFallback}
        />
      ) : null}
      <div className="min-w-0">
        {nameBadge ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("truncate font-medium text-ink", nameClassName)}>{name}</span>
            {nameBadge}
          </div>
        ) : (
          <p className={cn("truncate font-medium text-ink", nameClassName)}>{name}</p>
        )}
        {subtitle ? (
          <p className={cn("font-mono text-[10.5px] text-muted", subtitleClassName)}>
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}
