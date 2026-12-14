"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useId } from "react";
import { ErpSelect, ErpToolbarPillButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { cn } from "@/lib/utils";

export interface ErpMobileSortOption<TColumn extends string = string> {
  column: TColumn;
  label: string;
}

interface ErpMobileSortBarProps<TColumn extends string = string> {
  options: ReadonlyArray<ErpMobileSortOption<TColumn>>;
  sortKey: TColumn | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: TColumn) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Compact mobile/tablet (`lg:hidden`) sort control bar paired with card views
 * when desktop columns are hidden.
 */
export function ErpMobileSortBar<TColumn extends string = string>({
  options,
  sortKey,
  sortDir,
  onToggleSort,
  ariaLabel = "Sort records by",
  className,
}: ErpMobileSortBarProps<TColumn>) {
  const selectId = useId();
  if (options.length === 0) return null;

  const activeColumn = sortKey ?? options[0].column;
  const SortDirIcon = sortDir === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className={cn("flex items-center justify-between gap-2 lg:hidden", className)}>
      <label htmlFor={selectId} className="text-xs font-medium text-muted">
        Sort by
      </label>
      <div className="flex items-center gap-1.5">
        <ErpSelect
          id={selectId}
          aria-label={ariaLabel}
          sizeVariant="compact"
          rounded="xl"
          noMargin
          value={activeColumn}
          onChange={(e) => onToggleSort(e.target.value as TColumn)}
          className="w-auto min-w-[8.5rem] rounded-full px-3"
        >
          {options.map((option) => (
            <option key={option.column} value={option.column}>
              {option.label}
            </option>
          ))}
        </ErpSelect>
        <ErpToolbarPillButton
          onClick={() => onToggleSort(activeColumn)}
          aria-label={sortDir === "asc" ? "Sort descending" : "Sort ascending"}
        >
          <SortDirIcon className="size-3.5 text-accent" aria-hidden />
          <span className="uppercase">{sortDir}</span>
        </ErpToolbarPillButton>
      </div>
    </div>
  );
}
