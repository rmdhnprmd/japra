"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { CategoryPresetIcon, PRODUCT_CATEGORY_PRESETS } from "@japra/ui/product";
import type { FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSelectableChip } from "@/components/erp/shared/forms/ErpSelectableChip";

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
          <ErpButton
            variant="ghost"
            size="xs"
            disabled={submitting}
            onClick={onCancelEdit}
          >
            Cancel edit
          </ErpButton>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
        <ErpFormField
          htmlFor="category-form-name"
          label="Category Name"
          required
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="category-form-name"
            required
            maxLength={80}
            disabled={submitting}
            sizeVariant="compact"
            placeholder="e.g., Minuman, Makanan, Retail"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            className="bg-surface text-xs"
          />
        </ErpFormField>
        <ErpFormField
          htmlFor="category-form-sort"
          label="Sort Order"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="category-form-sort"
            type="number"
            min="0"
            max="9999"
            disabled={submitting}
            mono
            sizeVariant="compact"
            value={sortOrder}
            onChange={(e) => onChangeSortOrder(e.target.value)}
            className="bg-surface text-xs"
          />
        </ErpFormField>
      </div>

      <div>
        <span className="block text-[11px] font-medium text-muted">
          Placeholder Icon &amp; Card Accent
        </span>
        <div className="mt-1.5 grid grid-cols-4 gap-2">
          {PRODUCT_CATEGORY_PRESETS.map((preset) => {
            const selected = preset.key === iconKey;
            return (
              <ErpSelectableChip
                key={preset.key}
                variant="tile"
                selected={selected}
                disabled={submitting}
                onClick={() => onChangeIconKey(preset.key)}
              >
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-md"
                  style={{ backgroundImage: preset.gradient }}
                >
                  <CategoryPresetIcon iconKey={preset.key} className="size-3.5" />
                </span>
                <span className="truncate">{preset.labelEn}</span>
              </ErpSelectableChip>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <ErpButton
          type="submit"
          size="sm"
          disabled={submitting || !name.trim()}
          className="min-h-8 px-3.5"
        >
          {submitting ? "Saving..." : editingId ? "Save Category" : "Add Category"}
        </ErpButton>
      </div>
    </form>
  );
}
