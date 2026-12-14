"use client";

import { Check } from "lucide-react";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { cn } from "@/lib/utils";
import type { QuickAccessCatalogItem } from "./quickAccessCatalog";

interface QuickAccessCustomizeRowProps {
  item: QuickAccessCatalogItem;
  checked: boolean;
  onToggle: (href: string) => void;
}

/**
 * Selectable Quick Access shortcut row inside `QuickAccessCustomizeTab`.
 */
export function QuickAccessCustomizeRow({
  item,
  checked,
  onToggle,
}: QuickAccessCustomizeRowProps) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onToggle(item.href)}
      className="flex w-[calc(100%+1rem)] -mx-2 cursor-pointer items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-bg/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
          checked ? item.toneClass : "bg-surface-2 text-muted",
        )}
      >
        <ErpSolidIcon name={item.icon} solid={checked} className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-ink">{item.title}</p>
        <p className="truncate text-xs text-muted">{item.description}</p>
      </div>

      <span
        className={cn(
          "inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors",
          checked
            ? "bg-accent text-accent-ink"
            : "border border-line-strong/80 bg-transparent",
        )}
      >
        {checked ? <Check className="size-3" aria-hidden /> : null}
      </span>
    </button>
  );
}
