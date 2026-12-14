"use client";

import type { LucideIcon } from "lucide-react";

interface WarehouseEmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
}

/**
 * Quiet-luxury dashed empty state consistent with Branch Transfers and Stock Opnames.
 */
export function WarehouseEmptyState({
  icon: Icon,
  title,
  description,
}: WarehouseEmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong/70 bg-bg/35 px-6 py-12 text-center">
      <span className="mx-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-accent">
        <Icon className="size-4" aria-hidden />
      </span>
      <h2 className="mt-3 text-sm font-semibold tracking-tight text-ink">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">{description}</p>
    </div>
  );
}
