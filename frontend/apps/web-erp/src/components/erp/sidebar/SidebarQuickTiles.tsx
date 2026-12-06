"use client";

import type { QuickNavSlotPreferenceDto } from "@japra/api-contract";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { findActiveQuickSlotKey, resolveQuickSlotRoutes } from "@/lib/workspace/nav/quickSlots";
import type { DdnsNavGroup } from "@/lib/workspace/nav/types";
import { ErpSolidIcon } from "../shared/ui/ErpSolidIcon";

interface SidebarQuickTilesProps {
  groups: DdnsNavGroup[];
  pathname: string;
  currentSearch?: string;
  quickNavPreferences?: ReadonlyArray<QuickNavSlotPreferenceDto> | null;
  onCloseMobile: () => void;
}

export function SidebarQuickTiles({
  groups,
  pathname,
  currentSearch = "",
  quickNavPreferences,
  onCloseMobile,
}: SidebarQuickTilesProps) {
  const tiles = resolveQuickSlotRoutes(groups, 4, quickNavPreferences);
  if (tiles.length === 0) return null;

  const activeKey = findActiveQuickSlotKey(tiles, pathname, currentSearch);

  return (
    <div className="px-3 pb-4" aria-label="Quick navigation tiles">
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => {
          const active = tile.key === activeKey;

          return (
            <Link
              key={tile.key}
              href={tile.href}
              onClick={onCloseMobile}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex flex-col items-center justify-center gap-1.5 rounded-[14px] px-2.5 py-3 text-center transition-all duration-150",
                active
                  ? "bg-[var(--erp-lime)] text-[var(--erp-lime-ink)] shadow-sm hover:brightness-95"
                  : "border border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <ErpSolidIcon
                name={tile.icon}
                solid
                className={cn(
                  "size-5 transition-transform duration-150 group-hover:scale-105",
                  active ? "text-[var(--erp-lime-ink)]" : "text-ink",
                )}
              />
              <span className="max-w-full truncate text-[11.5px] font-medium leading-tight">
                {tile.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
