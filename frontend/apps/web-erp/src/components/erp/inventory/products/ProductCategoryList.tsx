"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { CategoryPresetIcon, getCategoryPreset } from "@japra/ui/product";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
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
        <div className="border-b border-line/70 px-5 py-2.5 sm:px-6">
          <ErpSearchInput
            aria-label="Search categories"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            onClear={() => onChangeSearch("")}
            clearAriaLabel="Clear category search"
            placeholder="Search categories..."
            containerClassName="h-8 rounded-lg border border-line/80 bg-surface px-2.5 text-xs focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15 hover:border-line/80"
            className="text-xs placeholder:text-muted/75"
          />
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto lg:max-h-[460px]">
        {totalCount === 0 ? (
          <ErpEmptyState
            variant="plain"
            icon={Tags}
            title="No categories yet"
            description="Create your first category on the right to organize products and POS tabs."
            className="h-full min-h-[260px] justify-center py-10"
          />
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
                        <ErpButton
                          variant="ghost"
                          size="xs"
                          disabled={submitting}
                          onClick={() => onEdit(cat)}
                          aria-label={`Edit ${cat.name}`}
                          className="size-7 p-0 text-muted hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </ErpButton>
                        <ErpButton
                          variant="ghost"
                          size="xs"
                          disabled={submitting}
                          onClick={() => onRequestDelete(cat.id)}
                          aria-label={`Delete ${cat.name}`}
                          className="size-7 p-0 text-muted hover:bg-danger-soft hover:text-danger-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </ErpButton>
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
