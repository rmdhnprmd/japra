"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { Save } from "lucide-react";
import { ErpDrawerFrame } from "@/components/erp/shared/overlays/ErpDrawerFrame";
import { ErpModalError, ErpModalFooter } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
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
    <ErpDrawerFrame
      surface="bg"
      eyebrow={product.sku}
      title={`Edit Product · ${product.name}`}
      headerClassName="items-center"
      bodyClassName="space-y-5"
      onClose={onClose}
      closeLabel="Close edit drawer"
      closeDisabled={form.submitting}
      onSubmit={form.handleSubmit}
      footer={
        <ErpModalFooter
          buttonRounded="xl"
          className="bg-surface px-6 py-3.5"
          onCancel={onClose}
          submitting={form.submitting}
          submitIcon={<Save className="size-3.5" aria-hidden />}
          submitLabel={form.submitting ? "Saving..." : "Save Changes"}
        />
      }
    >
      <ErpModalError message={form.error} />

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
        onUpdate={form.updateUom}
        onRemove={form.removeUom}
      />
    </ErpDrawerFrame>
  );
}
