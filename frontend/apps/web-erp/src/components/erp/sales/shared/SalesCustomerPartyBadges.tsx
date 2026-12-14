"use client";

import type { ReactNode } from "react";
import {
  ErpStatusBadge,
  type ErpStatusBadgeProps,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

/**
 * Compact location badge displayed beside a B2B customer name across Sales tables and details.
 */
export function CustomerLocationBadge({
  locationName,
  tone = "surface",
  shape = "rounded",
  className,
}: {
  locationName?: string | null;
  tone?: ErpStatusBadgeTone;
  shape?: ErpStatusBadgeProps["shape"];
  className?: string;
}) {
  const trimmed = locationName?.trim();
  if (!trimmed) return null;

  const isDefaultCompact = tone === "surface" && shape === "rounded";

  return (
    <ErpStatusBadge
      tone={tone}
      shape={shape}
      mono={!isDefaultCompact}
      className={cn(
        isDefaultCompact && "border-line px-1.5 font-medium text-muted",
        className,
      )}
    >
      {trimmed}
    </ErpStatusBadge>
  );
}

/**
 * Reusable phrasing-safe mailto link (or fallback) for B2B customer contact cards.
 */
export function CustomerEmailLink({
  email,
  accent = false,
  truncate = true,
  fallback = null,
}: {
  email?: string | null;
  accent?: boolean;
  truncate?: boolean;
  fallback?: ReactNode;
}) {
  const trimmed = email?.trim();
  if (!trimmed) return <>{fallback}</>;

  return (
    <a
      href={`mailto:${trimmed}`}
      title={trimmed}
      className={cn(
        truncate && "block truncate",
        accent ? "break-all text-accent hover:underline" : "hover:text-ink hover:underline",
      )}
    >
      {trimmed}
    </a>
  );
}
