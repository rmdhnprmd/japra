"use client";

import type { ReactNode } from "react";
import { useHoloTilt } from "@/hooks/use-holo-tilt";
import { cn } from "@/lib/utils";
import "@/styles/holo-card.css";

interface HoloCardProps {
  children: ReactNode;
  /** Applied to the outer layout/entrance wrapper (e.g. `.auth-card-enter`, width, positioning). */
  className?: string;
  /** Applied to the tilting card surface (e.g. shadow overrides). */
  surfaceClassName?: string;
  /** Maximum tilt angle in degrees along each axis. */
  maxTilt?: number;
}

/**
 * Interactive holographic card wrapper with spring-driven 3D pointer tilt,
 * a hue-shifting rainbow foil sheet, specular glare, and a leaning contact shadow.
 */
export function HoloCard({
  children,
  className,
  surfaceClassName,
  maxTilt = 10,
}: HoloCardProps) {
  const { rootRef, pointerHandlers } = useHoloTilt(maxTilt);

  return (
    <div
      ref={rootRef}
      {...pointerHandlers}
      className={cn("holo-card-root relative hover:z-20", className)}
    >
      {/* Dynamic leaning contact shadow beneath the card */}
      <div aria-hidden className="holo-card-shadow pointer-events-none" />

      {/* 3D spring-tilting card surface */}
      <div
        className={cn(
          "holo-card-surface relative overflow-hidden rounded-xl border border-line bg-surface p-5",
          surfaceClassName,
        )}
      >
        <div className="relative z-10">{children}</div>

        {/* Rainbow holographic foil sheet */}
        <div aria-hidden className="holo-card-foil pointer-events-none" />

        {/* Specular light glare */}
        <div aria-hidden className="holo-card-glare pointer-events-none" />

        {/* Iridescent inner rim catchlight */}
        <div aria-hidden className="holo-card-rim pointer-events-none" />
      </div>
    </div>
  );
}
