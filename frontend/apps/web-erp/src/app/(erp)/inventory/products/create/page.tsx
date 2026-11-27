"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { ProductBranchField } from "@/components/erp/inventory/ProductBranchField";
import { ProductCategoryManagerModal } from "@/components/erp/inventory/ProductCategoryManagerModal";
import { ProductFormFields } from "@/components/erp/inventory/ProductFormFields";
import { ProductImageUploader } from "@/components/erp/inventory/ProductImageUploader";
import { ProductSummaryCard } from "@/components/erp/inventory/ProductSummaryCard";
import { ProductUomEditor } from "@/components/erp/inventory/ProductUomEditor";
import { resolveCategoryIconForPreview } from "@/components/erp/inventory/productFormTypes";
import { useCreateProductForm } from "@/components/erp/inventory/useCreateProductForm";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

function CreateInventoryProductContent() {
  const form = useCreateProductForm();
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const previewMeta = resolveCategoryIconForPreview(form.categories, form.values.categoryId);

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Core · PSAK 202"
        title="Create Product"
        description="Register a new SKU with category, visual photo, pricing, tax rate, and multi-UoM conversions."
        actions={
          <Link
            href="/inventory/products"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Products</span>
          </Link>
        }
      />

      <InventorySubNav />

      <ErpFeedbackAlerts
        blockPayload={form.feedback.blockPayload}
        onDismissBlock={() => form.feedback.setBlockPayload(null)}
        errorMessage={form.feedback.errorMessage}
        notice={form.feedback.notice}
      />

      <form onSubmit={form.handleSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="space-y-5 lg:col-span-8">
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

        <ProductSummaryCard
          branchName={form.effectiveBranch?.name ?? ""}
          categoryName={previewMeta.categoryName}
          values={form.values}
          uoms={form.uoms}
          submitting={form.submitting}
        />
      </form>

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
    </div>
  );
}

export default function CreateInventoryProductPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}
      requirePermissions={["inventory.manage_products"]}
      requireOperationalMutation
    >
      <CreateInventoryProductContent />
    </ErpRouteGuard>
  );
}
