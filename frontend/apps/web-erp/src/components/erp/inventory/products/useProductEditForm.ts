"use client";

import type { ProductDto } from "@japra/api-contract";
import { useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";
import { updateInventoryProduct } from "@/lib/workspace/workspaceClient";
import {
  getActiveInventoryBranches,
  resolveEffectiveInventoryBranchId,
} from "./inventoryBranchScope";
import {
  MAX_ALT_UOMS,
  buildInitialFormValues,
  buildInitialUomRows,
  createEmptyUomRow,
  hasProductFormChanges,
  validateAndSerializeUoms,
  type ProductFormValues,
  type UomConversionRow,
} from "./productFormTypes";

export function useProductEditForm(
  product: ProductDto,
  onSaved: (updated: ProductDto) => void,
  onClose: () => void,
) {
  const { context, selectedScope } = useWorkspaceContext();
  const activeBranches = useMemo(() => getActiveInventoryBranches(context), [context]);

  const initialBranchId = useMemo(() => {
    const matched = product.stocks.find((s) =>
      activeBranches.some((b) => b.id === s.branch_id),
    );
    return matched?.branch_id ?? "";
  }, [activeBranches, product.stocks]);

  const [manualBranchId, setManualBranchId] = useState(initialBranchId);
  const effectiveBranchId = useMemo(
    () =>
      resolveEffectiveInventoryBranchId(context, selectedScope, manualBranchId, activeBranches),
    [context, selectedScope, manualBranchId, activeBranches],
  );

  const [values, setValues] = useState<ProductFormValues>(() =>
    buildInitialFormValues(product, effectiveBranchId),
  );
  const {
    lines: uoms,
    addLine: addDraftUom,
    updateLine: updateUom,
    removeLine: removeUom,
  } = useErpDraftLines<UomConversionRow>({
    keyPrefix: "uom-new",
    minLines: 0,
    createInitialLines: () => buildInitialUomRows(product),
    createLine: (key) => ({ ...createEmptyUomRow("uom-new", 0), key }),
  });

  const initialValues = useMemo(
    () => buildInitialFormValues(product, effectiveBranchId),
    [product, effectiveBranchId],
  );
  const initialUoms = useMemo(() => buildInitialUomRows(product), [product]);
  const activeBranchStock = useMemo(
    () => resolveBranchStock(product, effectiveBranchId),
    [product, effectiveBranchId],
  );
  const canSubmit = Boolean(effectiveBranchId && values.name.trim() && values.baseUom.trim());
  const isDirty = useMemo(
    () => hasProductFormChanges(values, initialValues, uoms, initialUoms),
    [values, initialValues, uoms, initialUoms],
  );
  const {
    submitting,
    errorMessage: error,
    setErrorMessage: setError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local" });

  function handleBranchChange(branchId: string) {
    setManualBranchId(branchId);
    const branchStock = product.stocks.find((s) => s.branch_id === branchId);
    setValues((prev) => ({
      ...prev,
      reorderLevel: String(branchStock?.min_reorder_level ?? 0),
      rackLocation: branchStock?.rack_location ?? "",
      branchSellPriceOverride:
        branchStock?.branch_sell_price_override !== null &&
        branchStock?.branch_sell_price_override !== undefined
          ? String(branchStock.branch_sell_price_override)
          : "",
    }));
  }

  function addUom() {
    if (uoms.length >= MAX_ALT_UOMS) return;
    addDraftUom();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!effectiveBranchId) {
      setError("Select a target branch before saving changes.");
      return;
    }
    if (!values.name.trim()) {
      setError("Product name is required.");
      return;
    }
    const uomCheck = validateAndSerializeUoms(uoms);
    if (!uomCheck.ok) {
      setError(uomCheck.error);
      return;
    }

    await runMutation(
      () =>
        updateInventoryProduct(product.id, {
          branch_id: effectiveBranchId,
          category_id: values.categoryId || null,
          name: values.name.trim(),
          short_description: values.shortDescription.trim() || null,
          barcode: values.barcode.trim() || null,
          image_data_url: values.imageDataUrl,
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
          branch_sell_price_override:
            values.branchSellPriceOverride.trim() !== ""
              ? Math.max(0, Number(values.branchSellPriceOverride) || 0)
              : null,
          uoms: uomCheck.serialized,
        }),
      {
        errorFallback: "Failed to update product.",
        onSuccess: (res) => {
          if (!res.data?.data) return;
          onSaved(res.data.data);
          onClose();
        },
      },
    );
  }

  return {
    selectedScope,
    activeBranches,
    effectiveBranchId,
    defaultBranchName: context?.user.branch?.name,
    activeBranchStock,
    values,
    setValues,
    uoms,
    canSubmit,
    isDirty,
    submitting,
    error,
    handleBranchChange,
    addUom,
    updateUom,
    removeUom,
    handleSubmit,
  };
}
