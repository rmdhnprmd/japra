"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { FolderPlus, Package } from "lucide-react";
import type { ProductFormValues } from "./productFormTypes";

interface ProductIdentitySectionProps {
  idPrefix: string;
  mode: "create" | "edit";
  values: ProductFormValues;
  categories: ProductCategoryDto[];
  disabled?: boolean;
  branchSlot?: React.ReactNode;
  imageSlot?: React.ReactNode;
  onQuickCreateCategory?: () => void;
  onChange: (patch: Partial<ProductFormValues>) => void;
}

export function ProductIdentitySection({
  idPrefix,
  mode,
  values,
  categories,
  disabled = false,
  branchSlot,
  imageSlot,
  onQuickCreateCategory,
  onChange,
}: ProductIdentitySectionProps) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <Package className="size-4 text-accent" aria-hidden />
        <div>
          <h2 className="text-sm font-semibold text-ink">Product Identity &amp; Category</h2>
          <p className="text-[11px] text-muted">
            Set SKU, name, category, short description, and optional photo for POS cards.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {mode === "create" ? branchSlot : null}

        <div>
          <label htmlFor={`${idPrefix}-sku`} className="block text-xs font-medium text-ink">
            SKU *
          </label>
          <input
            id={`${idPrefix}-sku`}
            name="sku"
            autoComplete="off"
            required
            disabled={disabled || mode === "edit"}
            maxLength={80}
            placeholder="e.g., SKU-COFFEE-01"
            value={values.sku}
            onChange={(e) => onChange({ sku: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs uppercase text-ink disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-name`} className="block text-xs font-medium text-ink">
            Product Name *
          </label>
          <input
            id={`${idPrefix}-name`}
            name="name"
            autoComplete="off"
            required
            disabled={disabled}
            maxLength={200}
            placeholder="e.g., Kopi Susu Gula Aren"
            value={values.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}-category`} className="block text-xs font-medium text-ink">
              Category (Optional)
            </label>
            {onQuickCreateCategory ? (
              <button
                type="button"
                disabled={disabled}
                onClick={onQuickCreateCategory}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
              >
                <FolderPlus className="size-3" aria-hidden />
                <span>+ New Category</span>
              </button>
            ) : null}
          </div>
          <select
            id={`${idPrefix}-category`}
            name="category_id"
            disabled={disabled}
            value={values.categoryId}
            onChange={(e) => onChange({ categoryId: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            <option value="">Uncategorized</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-barcode`} className="block text-xs font-medium text-ink">
            Barcode (Optional)
          </label>
          <input
            id={`${idPrefix}-barcode`}
            name="barcode"
            autoComplete="off"
            disabled={disabled}
            maxLength={100}
            placeholder="EAN-13 / QR / internal barcode"
            value={values.barcode}
            onChange={(e) => onChange({ barcode: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>

        <div className="sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor={`${idPrefix}-desc`} className="block text-xs font-medium text-ink">
              Short Description (Optional)
            </label>
            <span className="font-mono text-[10.5px] text-muted">
              {values.shortDescription.length}/160
            </span>
          </div>
          <textarea
            id={`${idPrefix}-desc`}
            name="short_description"
            rows={2}
            disabled={disabled}
            maxLength={160}
            placeholder="Displayed beneath product name on POS cards (e.g., Double espresso with palm sugar)"
            value={values.shortDescription}
            onChange={(e) => onChange({ shortDescription: e.target.value })}
            className="mt-1.5 w-full resize-none rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>

        {imageSlot ? <div className="sm:col-span-2">{imageSlot}</div> : null}
      </div>
    </section>
  );
}
