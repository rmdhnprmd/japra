"use client";

import { useState } from "react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import { InventorySubNav } from "../InventorySubNav";
import { ProductBranchField } from "./ProductBranchField";
import { ProductCategoryManagerModal } from "./ProductCategoryManagerModal";
import { ProductFormFields } from "./ProductFormFields";
import { ProductImageUploader } from "./ProductImageUploader";
import { ProductSummaryCard } from "./ProductSummaryCard";
import { ProductUomEditor } from "./ProductUomEditor";
import { resolveCategoryIconForPreview } from "./productFormTypes";
import { useCreateProductForm } from "./useCreateProductForm";

export function CreateProductWorkspace() {
  const form = useCreateProductForm();
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const previewMeta = resolveCategoryIconForPreview(form.categories, form.values.categoryId);

  return (
    <ErpDocumentCreateShell
      title="Create Product"
      description="Register a new SKU with category, visual photo, pricing, tax rate, and multi-UoM conversions."
      backHref="/inventory/products"
      backLabel="Back to Products"
      subNav={<InventorySubNav />}
      feedback={form.feedback}
      onSubmit={form.handleSubmit}
      wrapLinesSection={false}
      detailsSection={
        <ProductFormFields
          idPrefix="create-product"
          mode="create"
          values={form.values}
          categories={form.categories}
          disabled={form.submitting}
          onQuickCreateCategory={() => setCategoryModalOpen(true)}
          onChange={(patch) => form.setValues((prev) => ({ ...prev, ...patch }))}
          branchSlot={
            <ProductBranchField
              idPrefix="create-product"
              selectedScope={form.selectedScope}
              effectiveBranchId={form.effectiveBranchId}
              effectiveBranchName={form.effectiveBranch?.name}
              activeBranches={form.activeInventoryBranches}
              onChangeBranch={form.setManualBranchId}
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
      }
      linesSection={
        <ProductUomEditor
          uoms={form.uoms}
          baseUom={form.values.baseUom}
          disabled={form.submitting}
          onAdd={form.addUom}
          onUpdate={form.updateUom}
          onRemove={form.removeUom}
        />
      }
      sidebar={
        <ProductSummaryCard
          branchName={form.effectiveBranch?.name ?? ""}
          categoryName={previewMeta.categoryName}
          values={form.values}
          uoms={form.uoms}
          submitting={form.submitting}
        />
      }
      overlays={
        <ProductCategoryManagerModal
          open={categoryModalOpen}
          categories={form.categories}
          onClose={() => setCategoryModalOpen(false)}
          onCategoriesChanged={(next, created) => {
            form.setCategories(next);
            if (created) {
              form.setValues((prev) => ({ ...prev, categoryId: created.id }));
            }
          }}
        />
      }
    />
  );
}
