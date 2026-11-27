"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  createInventoryProduct,
  fetchProductCategories,
} from "@/lib/workspace/workspaceClient";
import {
  getActiveInventoryBranches,
  resolveEffectiveInventoryBranchId,
} from "./inventoryBranchScope";
import {
  MAX_ALT_UOMS,
  buildInitialFormValues,
  validateAndSerializeUoms,
  type ProductFormValues,
  type UomConversionRow,
} from "./productFormTypes";

export function useCreateProductForm() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();

  const activeInventoryBranches = useMemo(() => getActiveInventoryBranches(context), [context]);
  const [manualBranchId, setManualBranchId] = useState("");
  const effectiveBranchId = useMemo(
    () =>
      resolveEffectiveInventoryBranchId(
        context,
        selectedScope,
        manualBranchId,
        activeInventoryBranches,
      ),
    [context, selectedScope, manualBranchId, activeInventoryBranches],
  );
  const effectiveBranch =
    activeInventoryBranches.find((b) => b.id === effectiveBranchId) ??
    (context?.user.branch?.id === effectiveBranchId ? context.user.branch : null);

  const [categories, setCategories] = useState<ProductCategoryDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [values, setValues] = useState<ProductFormValues>(() => buildInitialFormValues());
  const [uoms, setUoms] = useState<UomConversionRow[]>([]);
  const [nextUomKey, setNextUomKey] = useState(1);

  useEffect(() => {
    let active = true;
    fetchProductCategories().then((res) => {
      if (active && res.ok && res.data?.data) {
        setCategories(res.data.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function addUom() {
    if (uoms.length >= MAX_ALT_UOMS) return;
    setUoms((prev) => [
      ...prev,
      {
        key: `uom-${nextUomKey}`,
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

    setSubmitting(true);
    const res = await createInventoryProduct({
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
      min_reorder_level: Math.max(0, Number(values.reorderLevel) || 0),
      rack_location: values.rackLocation.trim() || null,
      uoms: uomCheck.serialized.length > 0 ? uomCheck.serialized : undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to add product to the catalog.");
      return;
    }
    const createdSku = res.data?.data?.sku ?? values.sku.trim().toUpperCase();
    router.push(`/inventory/products?created=${encodeURIComponent(createdSku)}`);
  }

  return {
    selectedScope,
    activeInventoryBranches,
    effectiveBranchId,
    effectiveBranch,
    setManualBranchId,
    categories,
    setCategories,
    values,
    setValues,
    uoms,
    setUoms,
    addUom,
    submitting,
    feedback,
    handleSubmit,
  };
}
