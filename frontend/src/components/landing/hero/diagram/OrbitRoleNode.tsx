"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";
import type { HeroRoleId, HeroRoleNode as HeroRoleItem } from "../../content/types";
import {
  ROLE_ICON_MAP,
  ROLE_TINT_RING,
  type OrbitCoord,
} from "./orbitGeometry";

type OrbitRoleNodeProps = {
  role: HeroRoleItem;
  coord: OrbitCoord;
  isActive: boolean;
  isPrimary: boolean;
  onSelect: (roleId: HeroRoleId) => void;
};

export const OrbitRoleNode = memo(function OrbitRoleNode({
  role,
  coord,
  isActive,
  isPrimary,
  onSelect,
}: OrbitRoleNodeProps) {
  const Icon = ROLE_ICON_MAP[role.id];

  return (
    <button
      type="button"
      onClick={() => onSelect(role.id)}
      aria-pressed={isPrimary}
      aria-label={`${role.label}: ${role.scope}`}
      style={{ left: coord.leftPct, top: coord.topPct }}
      className="group absolute z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        className={cn(
          "relative grid size-8 place-items-center rounded-md border border-dotted transition-[transform,border-color,background-color] duration-300 sm:size-9 lg:size-8 xl:size-9",
          isActive
            ? cn(ROLE_TINT_RING[role.tint], "scale-105 shadow-xs")
            : "border-line-strong bg-[#16181b] text-muted group-hover:border-accent/60 group-hover:text-ink",
          isPrimary
            ? "ring-2 ring-accent/55 shadow-[0_0_0_5px_var(--accent-soft)]"
            : null,
        )}
      >
        <Icon
          className="size-3.5 sm:size-4 lg:size-3.5 xl:size-4"
          aria-hidden
        />
        <span
          aria-hidden
          className={cn(
            "absolute -right-0.5 -bottom-0.5 size-2 rounded-[2px] border border-[#121314] transition-colors duration-300",
            isActive ? "bg-positive" : "bg-muted/45",
          )}
        />
      </span>
      <span
        className={cn(
          "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm border border-dotted px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-medium uppercase tracking-[0.04em] transition-colors duration-300 sm:text-[10px] lg:text-[9.5px] xl:text-[10px]",
          coord.labelPos === "top" ? "bottom-full mb-2" : "top-full mt-2",
          isActive
            ? "border-accent/45 bg-[#121314]/95 text-ink shadow-xs"
            : "border-transparent bg-[#121314]/80 text-muted group-hover:text-ink",
        )}
      >
        {role.shortLabel}
      </span>
    </button>
  );
});

