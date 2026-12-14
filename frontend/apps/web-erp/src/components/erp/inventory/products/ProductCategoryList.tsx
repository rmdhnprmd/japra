"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { CategoryPresetIcon, getCategoryPreset } from "@japra/ui/product";
import { Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";

interface ProductCategoryListProps {
  categories: ProductCategoryDto[];
  totalCount: number;
  editingId: string | null;
  confirmDeleteId: string | null;
  searchQuery: string;
  submitting: boolean;
  onChangeSearch: (value: string) => void;
  onNewCategory: () => void;
  onEdit: (category: ProductCategoryDto) => void;
  onRequestDelete: (categoryId: string | null) => void;
  onConfirmDelete: (categoryId: string) => void;
}

/**
 * Left-pane directory list of existing product categories with inline search,
 * edit selection, and inline delete confirmation.
 */
export function ProductCategoryList({
  categories,
  totalCount,
  editingId,
  confirmDeleteId,
  searchQuery,
  submitting,
  onChangeSearch,
  onNewCategory,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
}: ProductCategoryListProps) {
  const showSearch = totalCount > 6;

  return (
    <div className="flex flex-col bg-bg/25">
      <div className="flex items-center justify-between gap-2 border-b border-line/70 px-5 py-3.5 sm:px-6">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-ink">Categories</h3>
          <span className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">
            {totalCount}
          </span>
        </div>

        {editingId ? (
          <ErpButton
            type="button"
            variant="ghost"
            size="xs"
            disabled={submitting}
            onClick={onNewCategory}
            className="gap-1 text-accent hover:text-accent"
          >
            <Plus className="size-3" aria-hidden />
            <span>New</span>
          </ErpButton>
        ) : null}
      </div>

      {showSearch ? (
        <div className="relative border-b border-line/70 px-5 py-2.5 sm:px-6">
          <Search
            className="pointer-events-none absolute top-1/2 left-8 size-3.5 -translate-y-1/2 text-muted sm:left-9"
            aria-hidden
          />
          <input
            type="search"
            aria-label="Search categories"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search categories..."
            className="h-8 w-full rounded-lg border border-line/80 bg-surface pr-8 pl-8 text-xs text-ink placeholder:text-muted/75 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear category search"
              onClick={() => onChangeSearch("")}
              className="absolute top-1/2 right-7 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted transition hover:text-ink sm:right-8"
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto lg:max-h-[460px]">
        {totalCount === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-muted shadow-2xs">
              <Tags className="size-4" aria-hidden />
            </span>
            <p className="mt-3 text-xs font-semibold text-ink">No categories yet</p>
            <p className="mt-1 max-w-[24ch] text-[11.5px] leading-relaxed text-muted">
              Create your first category on the right to organize products and POS tabs.
            </p>
          </div>
        ) : categories.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-muted">
            No categories match &ldquo;{searchQuery.trim()}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-line/65">
            {categories.map((cat) => {
              const preset = getCategoryPreset(cat.icon_key);
              const isEditing = editingId === cat.id;
              const isConfirming = confirmDeleteId === cat.id;
              const productCount = cat.products_count ?? 0;

              return (
                <div
                  key={cat.id}
                  className={cn(
                    "group flex items-center justify-between gap-2.5 px-5 py-3 transition sm:px-6",
                    isEditing ? "bg-accent-soft/35" : "hover:bg-surface/80",
                  )}
                >
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onEdit(cat)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed"
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl shadow-2xs ring-1 ring-black/5 dark:ring-white/10"
                      style={{ backgroundImage: preset.gradient }}
                    >
                      <CategoryPresetIcon iconKey={cat.icon_key} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {cat.name}
                        </p>
                        {isEditing ? (
                          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            Editing
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                        #{cat.sort_order} · {productCount}{" "}
                        {productCount === 1 ? "product" : "products"}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {isConfirming ? (
                      <>
                        <ErpButton
                          type="button"
                          variant="danger"
                          size="xs"
                          disabled={submitting}
                          onClick={() => onConfirmDelete(cat.id)}
                          className="px-2.5 py-1 text-[11px]"
                        >
                          Delete
                        </ErpButton>
                        <ErpButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={submitting}
                          onClick={() => onRequestDelete(null)}
                          className="px-2 py-1 text-[11px] text-muted"
                        >
                          Cancel
                        </ErpButton>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => onEdit(cat)}
                          aria-label={`Edit ${cat.name}`}
                          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => onRequestDelete(cat.id)}
                          aria-label={`Delete ${cat.name}`}
                          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-danger-soft hover:text-danger-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
