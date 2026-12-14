"use client";

import type { ProductCategoryDto, ProductDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDrawer } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpSheetDrawerShell } from "@/components/erp/shared/overlays/ErpSheetDrawer";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatIdr } from "@/lib/workspace/formatters";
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

const qtyFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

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
      ariaLabelledBy="edit-product-drawer-title"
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
  const normalizedBaseUom = form.values.baseUom.trim() || "Pcs";

  const onHand = form.activeBranchStock?.on_hand_qty ?? 0;
  const isLowStock = form.activeBranchStock?.is_low_stock ?? false;
  const avgUnitCost = form.activeBranchStock?.avg_unit_cost ?? 0;
  const effectiveSellPrice =
    form.values.branchSellPriceOverride.trim() !== ""
      ? Math.max(0, Number(form.values.branchSellPriceOverride) || 0)
      : Math.max(0, Number(form.values.sellPrice) || 0);

  const summaryItems: ErpSheetSummaryItem[] = [
    {
      label: "On-Hand Stock",
      value: product.is_stock_tracked
        ? `${qtyFormatter.format(onHand)} ${normalizedBaseUom}`
        : "Non-stock",
      mono: product.is_stock_tracked,
      tone: !product.is_stock_tracked
        ? "muted"
        : onHand <= 0 || isLowStock
          ? "danger"
          : "default",
    },
    {
      label: "Moving Avg Cost",
      value: product.is_stock_tracked ? formatIdr(avgUnitCost) : "—",
      mono: product.is_stock_tracked,
      tone: product.is_stock_tracked ? "default" : "muted",
    },
    {
      label: "Effective Sell Price",
      value: formatIdr(effectiveSellPrice),
      mono: true,
      tone: "positive",
    },
  ];

  return (
    <ErpSheetDrawerShell
      title="Edit Product"
      titleId="edit-product-drawer-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={product.sku}
          title="SKU is permanent once registered"
        />
      }
      subtitle={form.values.name.trim() || product.name}
      onClose={onClose}
      closeLabel="Close edit product drawer"
      closeDisabled={form.submitting}
      errorMessage={form.error}
      onSubmit={form.handleSubmit}
      submitting={form.submitting}
      submitDisabled={!form.canSubmit || !form.isDirty}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      submitLabel={form.submitting ? "Saving Changes..." : "Save Changes"}
      footerLeading={
        <ErpModalDirtyStatus canSubmit={form.canSubmit} isDirty={form.isDirty} />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <section className="py-5 first:pt-0 last:pb-0">
          <ErpSheetSummaryStrip items={summaryItems} />
        </section>

        <ProductFormFields
          idPrefix="edit-product"
          mode="edit"
          sectionClassName="py-6"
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
          sectionClassName="py-6"
          uoms={form.uoms}
          baseUom={form.values.baseUom}
          disabled={form.submitting}
          onAdd={form.addUom}
          onUpdate={form.updateUom}
          onRemove={form.removeUom}
        />
      </ErpSplitFormCanvas>
    </ErpSheetDrawerShell>
  );
}
