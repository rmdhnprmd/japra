"use client";

import { cn } from "@/lib/utils";
import { extractInitials } from "@/lib/workspace/formatters";

const AVATAR_SIZE_CLASSES = {
  sm: "size-8 text-[10.5px]",
  md: "size-9 text-[11px]",
  lg: "size-16 text-base",
} as const;

const AVATAR_IMAGE_BORDER: Record<keyof typeof AVATAR_SIZE_CLASSES, string> = {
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
