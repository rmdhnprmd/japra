"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { CategoryPresetIcon, getCategoryPreset } from "@japra/ui/product";
import type { FormEvent } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { ProductCategoryIconPicker } from "./ProductCategoryIconPicker";

interface ProductCategoryFormProps {
  formId: string;
  name: string;
  iconKey: ProductCategoryIconKey;
  sortOrder: string;
  parsedOrder: number;
  editingId: string | null;
  submitting: boolean;
  onChangeName: (value: string) => void;
  onChangeIconKey: (value: ProductCategoryIconKey) => void;
  onChangeSortOrder: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
}

/**
 * Right-pane architectural editor for creating or updating a product category.
 */
export function ProductCategoryForm({
  formId,
  name,
  iconKey,
  sortOrder,
  parsedOrder,
  editingId,
  submitting,
  onChangeName,
  onChangeIconKey,
  onChangeSortOrder,
  onSubmit,
}: ProductCategoryFormProps) {
  const preset = getCategoryPreset(iconKey);
  const displayName = name.trim();

  return (
    <form
      id={formId}
      onSubmit={onSubmit}
      className="flex flex-col gap-5 p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-xl shadow-2xs ring-1 ring-black/5 dark:ring-white/10"
            style={{ backgroundImage: preset.gradient }}
          >
            <CategoryPresetIcon iconKey={preset.key} className="size-5" />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-sm font-semibold tracking-tight",
                displayName ? "text-ink" : "text-muted",
              )}
            >
              {displayName || "Untitled Category"}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-muted tabular-nums">
              {preset.labelEn} · Order #{parsedOrder}
            </p>
          </div>
        </div>

        <span
          className={cn(
            "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium",
            editingId
              ? "bg-accent-soft text-accent"
              : "border border-line bg-bg/60 text-muted",
          )}
        >
          {editingId ? "Editing" : "New"}
        </span>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_104px]">
        <ErpFormField
          htmlFor="category-form-name"
          label="Category Name"
          required
          labelTone="ink"
        >
          <ErpInput
            id="category-form-name"
            required
            maxLength={80}
            disabled={submitting}
            rounded="xl"
            noMargin
            placeholder="e.g., Electronics, Apparel, Beverages"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="category-form-sort"
          label="Sort Order"
          labelTone="ink"
        >
          <ErpInput
            id="category-form-sort"
            type="number"
            min="0"
            max="9999"
            disabled={submitting}
            mono
            rounded="xl"
            noMargin
            value={sortOrder}
            onChange={(e) => onChangeSortOrder(e.target.value)}
            className={cn(ERP_SPLIT_INPUT_CLASS, "tabular-nums")}
          />
        </ErpFormField>
      </div>

      <ProductCategoryIconPicker
        value={iconKey}
        disabled={submitting}
        onChange={onChangeIconKey}
      />
    </form>
  );
}
