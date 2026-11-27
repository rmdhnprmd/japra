"use client";

import type { PosProductCategoryDto } from "@japra/api-contract";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { cn } from "@japra/ui";

interface CatalogCategoryBarProps {
  categories: PosProductCategoryDto[];
  selectedCategoryId: string;
  totalCatalogCount: number;
  categoryCounts: Record<string, number>;
  hasUncategorizedProducts: boolean;
  onSelectCategory: (categoryId: string) => void;
}

export function CatalogCategoryBar({
  categories,
  selectedCategoryId,
  totalCatalogCount,
  categoryCounts,
  hasUncategorizedProducts,
  onSelectCategory,
}: CatalogCategoryBarProps) {
  const m = usePosMessages();

  const sortedCategories = [...categories].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });

  const pills: Array<{ id: string; label: string; count: number }> = [
    { id: "ALL", label: m.pos.register.categoryAll, count: totalCatalogCount },
    ...sortedCategories.map((cat) => ({
      id: cat.id,
      label: cat.name,
      count: categoryCounts[cat.id] ?? 0,
    })),
  ];

  if (hasUncategorizedProducts) {
    pills.push({
      id: "UNCATEGORIZED",
      label: m.pos.register.categoryOther,
      count: categoryCounts.UNCATEGORIZED ?? 0,
    });
  }

  return (
    <div className="rounded-b-[var(--r-card)] rounded-tr-[var(--r-card)] rounded-tl-none border border-line bg-surface p-2.5 shadow-[var(--shadow-card)] sm:px-3.5 sm:py-3">
      <div
        role="tablist"
        aria-label="Filter kategori produk"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto"
      >
        {pills.map((pill) => {
          const active = selectedCategoryId === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectCategory(pill.id)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition duration-150",
                active
                  ? "border-accent bg-surface font-semibold text-accent-text"
                  : "border-line bg-surface font-medium text-ink/85 hover:border-line-strong hover:bg-surface-2 hover:text-ink",
              )}
            >
              <span>{pill.label}</span>
              <span
                className={cn(
                  "font-mono text-[10px] tabular-nums",
                  active ? "text-accent-text/80" : "text-muted/80",
                )}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
