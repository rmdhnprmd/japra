"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ErpSortDir } from "../hooks/useErpSort";

export interface ErpSortableTableHeaderProps<TColumn extends string = string> {
  label: string;
  column: TColumn;
  activeKey: TColumn | null | undefined;
  activeDir: ErpSortDir;
  align?: "left" | "right";
  className?: string;
  onToggle: (column: TColumn) => void;
}

/**
 * Reusable sortable table column header matching the Approvals inbox table pattern.
 */
export function ErpSortableTableHeader<TColumn extends string = string>({
  label,
  column,
  activeKey,
  activeDir,
  align = "left",
  className,
  onToggle,
}: ErpSortableTableHeaderProps<TColumn>) {
  const isActive = activeKey === column;
  const Icon = !isActive ? ArrowUpDown : activeDir === "asc" ? ArrowUp : ArrowDown;

  return (
    <th
      className={cn("whitespace-nowrap px-3 py-3", align === "right" && "text-right", className)}
      aria-sort={isActive ? (activeDir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onToggle(column)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap uppercase tracking-wider transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          isActive ? "text-ink" : "text-muted",
          align === "right" && "ml-auto flex-row-reverse",
        )}
      >
        <span>{label}</span>
        <Icon
          className={cn("size-3 shrink-0", isActive ? "text-accent" : "text-muted/60")}
          aria-hidden
        />
      </button>
    </th>
  );
}
