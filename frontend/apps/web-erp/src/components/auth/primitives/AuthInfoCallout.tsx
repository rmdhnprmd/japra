"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AuthInfoCalloutProps {
  title?: ReactNode;
  description: ReactNode;
  icon?: ReactNode;
  iconSize?: "sm" | "md";
  surface?: "surface" | "subtle" | "muted";
  tone?: "neutral" | "peach";
  density?: "compact" | "default" | "relaxed";
  action?: ReactNode;
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}

const SURFACE_CLASSES = {
  surface: "border-line bg-surface",
  subtle: "border-line bg-bg/50",
  muted: "border-line bg-surface-2",
} as const;

const DENSITY_CLASSES = {
  compact: "rounded-lg p-3 text-[11.5px]",
  default: "rounded-lg p-3.5 text-[12px]",
  relaxed: "rounded-xl p-4 text-[12.5px]",
} as const;

/** Shared bordered guidance/notice box used for POS handoff, Passkey enrollment, and 2FA recovery. */
export function AuthInfoCallout({
  title,
  description,
  icon,
  iconSize = "sm",
  surface = "surface",
  tone = "neutral",
  density = "default",
  action,
  className,
  titleClassName,
  descriptionClassName,
}: AuthInfoCalloutProps) {
  const isPeach = tone === "peach";

  const body = (
    <div className={cn("min-w-0", action && "space-y-2")}>
      {title ? (
        <p
          className={cn(
            "font-semibold",
            isPeach ? "text-[var(--tint-ink-peach)]" : "text-ink",
            titleClassName,
          )}
        >
          {title}
        </p>
      ) : null}
      <p
        className={cn(
          isPeach ? "text-[var(--tint-ink-peach)]" : "text-muted",
          title ? (density === "compact" ? "mt-0.5 leading-snug" : "mt-1 leading-relaxed") : "leading-relaxed",
          descriptionClassName,
        )}
      >
        {description}
      </p>
      {action}
    </div>
  );

  return (
    <div
      className={cn(
        "border",
        isPeach ? "border-warning/25 bg-tint-peach" : SURFACE_CLASSES[surface],
        DENSITY_CLASSES[density],
        className,
      )}
    >
      {icon ? (
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex shrink-0 items-center justify-center bg-tint-lavender text-[var(--tint-ink-lavender)]",
              iconSize === "md" ? "size-10 rounded-lg" : "size-8 rounded-md",
            )}
          >
            {icon}
          </span>
          {body}
        </div>
      ) : (
        body
      )}
    </div>
  );
}
