"use client";

import type { ProductDto } from "@japra/api-contract";
import { useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  extractApiErrorMessage,
  updateInventoryProduct,
} from "@/lib/workspace/workspaceClient";
import {
  getActiveInventoryBranches,
  resolveEffectiveInventoryBranchId,
} from "./inventoryBranchScope";
import {
  MAX_ALT_UOMS,
  buildInitialFormValues,
  buildInitialUomRows,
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
  const [uoms, setUoms] = useState<UomConversionRow[]>(() => buildInitialUomRows(product));
  const [nextUomKey, setNextUomKey] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    setUoms((prev) => [
      ...prev,
      {
        key: `uom-new-${nextUomKey}`,
        uom_name: "",
        conversion_to_base: "12",
        barcode: "",
        sell_price_override: "",
      },
    ]);
    setNextUomKey((n) => n + 1);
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

    setSubmitting(true);
    const res = await updateInventoryProduct(product.id, {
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
      min_reorder_level: Math.max(0, Number(values.reorderLevel) || 0),
      rack_location: values.rackLocation.trim() || null,
      branch_sell_price_override:
        values.branchSellPriceOverride.trim() !== ""
          ? Math.max(0, Number(values.branchSellPriceOverride) || 0)
          : null,
      uoms: uomCheck.serialized,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.data) {
      setError(extractApiErrorMessage(res.data, "Failed to update product."));
      return;
    }
    onSaved(res.data.data);
    onClose();
  }

  return {
    selectedScope,
    activeBranches,
    effectiveBranchId,
    defaultBranchName: context?.user.branch?.name,
    values,
    setValues,
    uoms,
    setUoms,
    submitting,
    error,
    handleBranchChange,
    addUom,
    handleSubmit,
  };
}
