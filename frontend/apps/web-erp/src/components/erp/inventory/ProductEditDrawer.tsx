"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { Save, X } from "lucide-react";
import { ErpDrawer } from "@/components/erp/shared/ErpOverlay";
import { ProductBranchField } from "./ProductBranchField";
import { ProductFormFields } from "./ProductFormFields";
import { ProductImageUploader } from "./ProductImageUploader";
import { ProductUomEditor } from "./ProductUomEditor";
import { resolveCategoryIconForPreview } from "./productFormTypes";
import { useProductEditForm } from "./useProductEditForm";

interface ProductEditDrawerProps {
  open: boolean;
  product: ProductDto | null;
  categories: ProductCategoryDto[];
  onClose: () => void;
  onExited?: () => void;
  onSaved: (updated: ProductDto) => void;
}

export function ProductEditDrawer({
  open,
  product,
  categories,
  onClose,
  onExited,
  onSaved,
}: ProductEditDrawerProps) {
  return (
    <ErpDrawer
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-2xl"
      ariaLabel={product ? `Edit Product ${product.sku}` : "Edit Product"}
    >
      {product ? (
        <ProductEditDrawerBody
          key={product.id}
          product={product}
          categories={categories}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </ErpDrawer>
  );
}

function ProductEditDrawerBody({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: ProductDto;
  categories: ProductCategoryDto[];
  onClose: () => void;
  onSaved: (updated: ProductDto) => void;
}) {
  const form = useProductEditForm(product, onSaved, onClose);
  const previewMeta = resolveCategoryIconForPreview(categories, form.values.categoryId);

  return (
    <form
      onSubmit={form.handleSubmit}
      className="flex h-full w-full flex-col border-l border-line bg-bg shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-line bg-surface px-6 py-4">
        <div>
          <p className="font-mono text-[11px] font-semibold text-accent">{product.sku}</p>
          <h2 className="font-display text-base font-semibold text-ink">
            Edit Product · {product.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit drawer"
          className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-6">
        {form.error ? (
          <div className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink">
            {form.error}
          </div>
        ) : null}

        <ProductFormFields
          idPrefix="edit-product"
          mode="edit"
          values={form.values}
          categories={categories}
          disabled={form.submitting}
          onChange={(patch) => form.setValues((prev) => ({ ...prev, ...patch }))}
          branchSlot={
            <ProductBranchField
              idPrefix="edit-product"
              selectedScope={form.selectedScope}
              effectiveBranchId={form.effectiveBranchId}
              effectiveBranchName={form.defaultBranchName}
              activeBranches={form.activeBranches}
              onChangeBranch={form.handleBranchChange}
            />
          }
          imageSlot={
            <ProductImageUploader
              imageDataUrl={form.values.imageDataUrl}
              productName={form.values.name}
              categoryIconKey={previewMeta.iconKey}
              categoryName={previewMeta.categoryName}
              disabled={form.submitting}
              onChange={(nextDataUrl) =>
                form.setValues((prev) => ({ ...prev, imageDataUrl: nextDataUrl }))
              }
            />
          }
        />

        <ProductUomEditor
          uoms={form.uoms}
          baseUom={form.values.baseUom}
          disabled={form.submitting}
          onAdd={form.addUom}
          onUpdate={(key, patch) =>
            form.setUoms((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)))
          }
          onRemove={(key) => form.setUoms((prev) => prev.filter((row) => row.key !== key))}
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-6 py-3.5">
        <button
          type="button"
          disabled={form.submitting}
          onClick={onClose}
          className="rounded-xl border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={form.submitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          <Save className="size-3.5" aria-hidden />
          <span>{form.submitting ? "Saving..." : "Save Changes"}</span>
        </button>
      </div>
    </form>
  );
}
