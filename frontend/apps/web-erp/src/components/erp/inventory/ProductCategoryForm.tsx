"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { CategoryPresetIcon, PRODUCT_CATEGORY_PRESETS } from "@japra/ui/product";
import type { FormEvent } from "react";

interface ProductCategoryFormProps {
  name: string;
  iconKey: ProductCategoryIconKey;
  sortOrder: string;
  editingId: string | null;
  submitting: boolean;
  onChangeName: (value: string) => void;
  onChangeIconKey: (value: ProductCategoryIconKey) => void;
  onChangeSortOrder: (value: string) => void;
  onCancelEdit: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function ProductCategoryForm({
  name,
  iconKey,
  sortOrder,
  editingId,
  submitting,
  onChangeName,
  onChangeIconKey,
  onChangeSortOrder,
  onCancelEdit,
  onSubmit,
}: ProductCategoryFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-line bg-bg/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-ink">
          {editingId ? "Edit Category" : "New Category"}
        </h3>
        {editingId ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancelEdit}
            className="text-[11px] font-medium text-muted hover:text-ink"
          >
            Cancel edit
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
        <div>
          <label htmlFor="category-form-name" className="block text-[11px] font-medium text-muted">
            Category Name *
          </label>
          <input
            id="category-form-name"
            required
            maxLength={80}
            disabled={submitting}
            placeholder="e.g., Minuman, Makanan, Retail"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
          />
        </div>
        <div>
          <label htmlFor="category-form-sort" className="block text-[11px] font-medium text-muted">
            Sort Order
          </label>
          <input
            id="category-form-sort"
            type="number"
            min="0"
            max="9999"
            disabled={submitting}
            value={sortOrder}
            onChange={(e) => onChangeSortOrder(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
          />
        </div>
      </div>

      <div>
        <span className="block text-[11px] font-medium text-muted">
          Placeholder Icon &amp; Card Accent
        </span>
        <div className="mt-1.5 grid grid-cols-4 gap-2">
          {PRODUCT_CATEGORY_PRESETS.map((preset) => {
            const selected = preset.key === iconKey;
            return (
              <button
                key={preset.key}
                type="button"
                disabled={submitting}
                onClick={() => onChangeIconKey(preset.key)}
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                  selected
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-md"
                  style={{ backgroundImage: preset.gradient }}
                >
                  <CategoryPresetIcon iconKey={preset.key} className="size-3.5" />
                </span>
                <span className="truncate">{preset.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="inline-flex min-h-8 items-center rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving..." : editingId ? "Save Category" : "Add Category"}
        </button>
      </div>
    </form>
  );
}
