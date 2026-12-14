"use client";

import type {
  ProductDto,
  PurchaseRequisitionPriority,
  SupplierDto,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createPurchaseRequisition,
  fetchInventoryProducts,
  fetchSuppliers,
  submitPurchaseRequisition,
} from "@/lib/workspace/workspaceClient";
import {
  calculateDraftPrTotal,
  createEmptyDraftPrLine,
  type DraftPrLineState,
} from "./prUtils";

export function useCreateRequisitionForm() {
  const router = useRouter();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;

  const submitModeRef = useRef<"draft" | "submit">("draft");
  const [submittingMode, setSubmittingMode] = useState<"draft" | "submit" | null>(null);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [priority, setPriority] = useState<PurchaseRequisitionPriority>("NORMAL");
  const [neededByDate, setNeededByDate] = useState("");
  const [department, setDepartment] = useState("");
  const [justification, setJustification] = useState("");
  const [notes, setNotes] = useState("");

  const createLine = useCallback(
    (key: string) => createEmptyDraftPrLine(key, products),
    [products],
  );
  const { lines, addLine, updateLine, removeLine } = useErpDraftLines<DraftPrLineState>({
    createInitialLines: () => [createEmptyDraftPrLine("line-1")],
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
  const totals = calculateDraftPrTotal(lines);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;

  function setSubmitMode(mode: "draft" | "submit") {
    submitModeRef.current = mode;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a target branch before creating a requisition.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      feedback.setErrorMessage("Select a SKU on every requested line item.");
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);
    try {
      const createRes = await createPurchaseRequisition({
        branch_id: effectiveBranchId,
        priority,
        needed_by_date: neededByDate || undefined,
        department_or_cost_center: department.trim() || undefined,
        justification: justification.trim() || undefined,
        notes: notes.trim() || undefined,
        lines: lines.map((l) => ({
          product_id: l.product_id,
          qty_requested: Number(l.qty_requested) || 0,
          estimated_unit_price: Number(l.estimated_unit_price) || 0,
          preferred_supplier_id: l.preferred_supplier_id || undefined,
          notes: l.notes.trim() || undefined,
        })),
      });

      if (!createRes.ok || !createRes.data?.data) {
        handleApiError(createRes.data, "Failed to create Purchase Requisition.");
        return;
      }

      const created = createRes.data.data;
      if (mode === "submit") {
        const subRes = await submitPurchaseRequisition(created.id);
        if (!subRes.ok) {
          handleApiError(subRes.data, "Requisition saved as Draft, but failed to submit.");
          router.push(`/purchasing/requisitions/${created.id}`);
          return;
        }
      }

      router.push(`/purchasing/requisitions/${created.id}`);
    } finally {
      setSubmittingMode(null);
    }
  }

  return {
    feedback,
    branchScope,
    products,
    suppliers,
    loadingMaster,
    submittingMode,
    priority,
    setPriority,
    neededByDate,
    setNeededByDate,
    department,
    setDepartment,
    justification,
    setJustification,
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
