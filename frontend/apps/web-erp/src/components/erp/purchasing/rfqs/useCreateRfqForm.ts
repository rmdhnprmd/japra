"use client";

import type {
  ProductDto,
  PurchaseRequisitionDetailDto,
  SupplierDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createPurchaseRfq,
  fetchInventoryProducts,
  fetchPurchaseRequisitionDetail,
  fetchSuppliers,
  openPurchaseRfq,
} from "@/lib/workspace/workspaceClient";
import {
  buildRfqPrefillFromPr,
  createEmptyDraftRfqLine,
  type DraftRfqLineState,
} from "./rfqUtils";

export function useCreateRfqForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prIdParam = searchParams.get("pr_id")?.trim() || "";
  const prefillAppliedRef = useRef(false);

  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;

  const submitModeRef = useRef<"draft" | "open">("open");
  const [submittingMode, setSubmittingMode] = useState<"draft" | "open" | null>(null);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [sourcePr, setSourcePr] = useState<PurchaseRequisitionDetailDto | null>(null);
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);

  const createLine = useCallback(
    (key: string) => createEmptyDraftRfqLine(key, products),
    [products],
  );
  const { lines, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftRfqLineState>({
      createInitialLines: () => [createEmptyDraftRfqLine("line-1")],
      createLine,
    });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, prodRes, prRes] = await Promise.all([
        fetchSuppliers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
        prIdParam && !prefillAppliedRef.current
          ? fetchPurchaseRequisitionDetail(prIdParam)
          : Promise.resolve(null),
      ]);
      if (!isCurrent()) return;

      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      else handleApiError(prodRes.data, "Failed to load product catalog.");

      if (!prefillAppliedRef.current && prRes?.ok && prRes.data?.data) {
        prefillAppliedRef.current = true;
        const pr = prRes.data.data;
        setSourcePr(pr);
        setTitle(`RFQ for ${pr.pr_number}`);
        if (pr.needed_by_date) setDeadline(pr.needed_by_date);
        if (pr.lines.length > 0) {
          const prefill = buildRfqPrefillFromPr(pr);
          replaceLines(prefill.lines);
          if (prefill.preferredSupplierIds.length > 0) {
            setSelectedSupplierIds(prefill.preferredSupplierIds);
          }
        }
      }
    },
    [effectiveBranchId, handleApiError, prIdParam, replaceLines],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  function toggleSupplier(supplierId: string) {
    setSelectedSupplierIds((prev) =>
      prev.includes(supplierId)
        ? prev.filter((id) => id !== supplierId)
        : prev.length >= 30
          ? prev
          : [...prev, supplierId],
    );
  }

  function setSubmitMode(mode: "draft" | "open") {
    submitModeRef.current = mode;
  }

  const estimatedTargetTotal = lines.reduce((sum, l) => {
    const qty = Math.max(0, Number(l.qty_requested) || 0);
    const price = Math.max(0, Number(l.target_unit_price) || 0);
    return sum + qty * price;
  }, 0);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a branch before creating an RFQ.");
      return;
    }
    if (!title.trim()) {
      feedback.setErrorMessage("RFQ title is required.");
      return;
    }
    if (selectedSupplierIds.length === 0) {
      feedback.setErrorMessage("Invite at least 1 supplier.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      feedback.setErrorMessage("Select a SKU on every RFQ item.");
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);
    try {
      const createRes = await createPurchaseRfq({
        branch_id: effectiveBranchId,
        purchase_requisition_id: sourcePr?.id ?? undefined,
        title: title.trim(),
        submission_deadline: deadline || undefined,
        notes: notes.trim() || undefined,
        supplier_ids: selectedSupplierIds,
        lines: lines.map((l) => ({
          product_id: l.product_id,
          qty_requested: Number(l.qty_requested) || 0,
          target_unit_price:
            l.target_unit_price.trim() !== "" ? Number(l.target_unit_price) : undefined,
          notes: l.notes.trim() || undefined,
        })),
      });

      if (!createRes.ok || !createRes.data?.data) {
        handleApiError(createRes.data, "Failed to create Purchase RFQ.");
        return;
      }

      const created = createRes.data.data;
      if (mode === "open") {
        const openRes = await openPurchaseRfq(created.id);
        if (!openRes.ok) {
          handleApiError(openRes.data, "RFQ saved as Draft, but failed to open.");
        }
      }
      router.push(`/purchasing/rfqs/${created.id}`);
    } finally {
      setSubmittingMode(null);
    }
  }

  return {
    feedback,
    branchScope,
    products,
    suppliers,
    sourcePr,
    loadingMaster,
    submittingMode,
    title,
    setTitle,
    deadline,
    setDeadline,
    notes,
    setNotes,
    selectedSupplierIds,
    toggleSupplier,
    lines,
    addLine,
    updateLine,
    removeLine,
    selectedItemCount,
    estimatedTargetTotal,
    setSubmitMode,
    handleSubmit,
  };
}
