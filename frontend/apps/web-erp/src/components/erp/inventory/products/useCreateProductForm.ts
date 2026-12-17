"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  createInventoryProduct,
  fetchProductCategories,
} from "@/lib/workspace/workspaceClient";
import {
  MAX_ALT_UOMS,
  buildInitialFormValues,
  createEmptyUomRow,
  validateAndSerializeUoms,
  type ProductFormValues,
  type UomConversionRow,
} from "./productFormTypes";

export function useCreateProductForm() {
  const router = useRouter();
  const feedback = useErpFeedback();
  const branchScope = useModuleBranchScope("INVENTORY");
  const { selectedScope, activeBranches, effectiveBranchId, effectiveBranch, setManualBranchId } =
    branchScope;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [values, setValues] = useState<ProductFormValues>(() => buildInitialFormValues());
  const {
    lines: uoms,
    addLine: addDraftUom,
    updateLine: updateUom,
    removeLine: removeUom,
  } = useErpDraftLines<UomConversionRow>({
    keyPrefix: "uom",
    minLines: 0,
    createInitialLines: () => [],
    createLine: (key) => ({ ...createEmptyUomRow("uom", 0), key }),
  });

  const loadCategories = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchProductCategories();
    if (isCurrent() && res.ok && res.data?.data) {
      setCategories(res.data.data);
    }
  }, []);

  useErpAsyncLoad(loadCategories);

  function addUom() {
    if (uoms.length >= MAX_ALT_UOMS) return;
    addDraftUom();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a target branch before creating a product.");
      return;
    }
    if (!values.sku.trim() || !values.name.trim()) {
      feedback.setErrorMessage("SKU and product name are required.");
      return;
    }
    const uomCheck = validateAndSerializeUoms(uoms);
    if (!uomCheck.ok) {
      feedback.setErrorMessage(uomCheck.error);
      return;
    }

    await runMutation(
      () =>
        createInventoryProduct({
          branch_id: effectiveBranchId,
          category_id: values.categoryId || null,
          sku: values.sku.trim().toUpperCase(),
          name: values.name.trim(),
          short_description: values.shortDescription.trim() || null,
          image_data_url: values.imageDataUrl,
          barcode: values.barcode.trim() || null,
          base_uom: values.baseUom.trim() || "Pcs",
          default_sell_price: Math.max(0, Number(values.sellPrice) || 0),
          tax_rate: Number(values.taxRate) || 0,
          is_stock_tracked: values.isStockTracked,
          track_batches: values.trackBatches,
          track_batch_expiry: values.trackBatches,
          use_bins: values.useBins,
          valuation_method: values.valuationMethod || null,
          standard_cost: Math.max(0, Number(values.standardCost) || 0),
          unit_weight_kg: Math.max(0, Number(values.unitWeightKg) || 0),
          min_reorder_level: Math.max(0, Number(values.reorderLevel) || 0),
          rack_location: values.rackLocation.trim() || null,
          uoms: uomCheck.serialized.length > 0 ? uomCheck.serialized : undefined,
        }),
      {
        errorFallback: "Failed to add product to the catalog.",
        onSuccess: (res) => {
          const createdSku = res.data?.data?.sku ?? values.sku.trim().toUpperCase();
          feedback.setNotice(`Product ${createdSku} added to the inventory catalog.`);
          router.push(`/inventory/products?created=${encodeURIComponent(createdSku)}`);
        },
      },
    );
  }

  return {
    selectedScope,
    activeInventoryBranches: activeBranches,
    effectiveBranchId,
    effectiveBranch,
    setManualBranchId,
    categories,
    setCategories,
    values,
    setValues,
    uoms,
    addUom,
    updateUom,
    removeUom,
    submitting,
    feedback,
    handleSubmit,
  };
}
