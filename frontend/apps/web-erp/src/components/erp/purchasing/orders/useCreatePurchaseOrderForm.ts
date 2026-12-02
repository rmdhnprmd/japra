"use client";

import type { ProductDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import {
  createPurchaseOrder,
  fetchInventoryProducts,
  fetchSuppliers,
  submitPurchaseOrder,
} from "@/lib/workspace/workspaceClient";
import {
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "./PurchaseOrderLineItemsEditor";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpDraftSubmit } from "@/components/erp/shared/hooks/useErpDraftSubmit";

export function useCreatePurchaseOrderForm() {
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit(feedback);

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const createLine = useCallback(
    (key: string) => createEmptyDraftPoLine(key, products, false, effectiveBranchId),
    [effectiveBranchId, products],
  );
  const { lines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftPoLineState>({
      createInitialLines: () => [createEmptyDraftPoLine("line-1")],
      createLine,
    });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, prodRes] = await Promise.all([
        fetchSuppliers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      else handleApiError(prodRes.data, "Failed to load product catalog.");
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const totals = calculateDraftPoTotals(lines);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a target branch before creating a purchase order.");
      return;
    }
    if (!supplierId) {
      feedback.setErrorMessage("Select a supplier first.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      feedback.setErrorMessage("Select a SKU on every line item.");
      return;
    }

    await executeDraftOrSubmit({
      listHref: "/purchasing/orders",
      createFallbackError: "Failed to create draft purchase order.",
      createDocument: () =>
        createPurchaseOrder({
          branch_id: effectiveBranchId,
          supplier_id: supplierId,
          expected_delivery_date: deliveryDate || undefined,
          notes: notes.trim() || undefined,
          lines: serializeDraftPoLines(lines),
        }),
      submitDocument: (createdPo) => submitPurchaseOrder(createdPo.id),
      getDocumentNumber: (createdPo) => createdPo.po_number,
    });
  }

  return {
    feedback,
    branchScope,
    suppliers,
    products,
    loadingMaster,
    submittingMode,
    supplierId,
    setSupplierId,
    selectedSupplier,
    deliveryDate,
    setDeliveryDate,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    selectedItemCount,
    setSubmitMode,
    handleSubmit,
  };
}
