"use client";

import type { ProductDto, ProjectSummaryDto, SupplierDto } from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { fetchProjects } from "@/lib/workspace/client/projectsClient";
import {
  createPurchaseOrder,
  fetchInventoryProducts,
  fetchPurchaseOrderDetail,
  fetchSuppliers,
  submitPurchaseOrder,
} from "@/lib/workspace/workspaceClient";
import {
  buildDraftPoLinesFromOrder,
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "./PurchaseOrderLineItemsEditor";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpDraftSubmit } from "@/components/erp/shared/hooks/useErpDraftSubmit";

export function useCreatePurchaseOrderForm() {
  const searchParams = useSearchParams();
  const prefillSupplierId = searchParams.get("supplier_id")?.trim() || "";
  const duplicateFromPoId = searchParams.get("duplicate_from")?.trim() || "";
  const prefillAppliedRef = useRef(false);

  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit(feedback);

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [notes, setNotes] = useState("");
  const createLine = useCallback(
    (key: string) => createEmptyDraftPoLine(key, products, false, effectiveBranchId),
    [effectiveBranchId, products],
  );
  const { lines, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftPoLineState>({
      createInitialLines: () => [createEmptyDraftPoLine("line-1")],
      createLine,
    });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, prodRes, prjRes, dupRes] = await Promise.all([
        fetchSuppliers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
        fetchProjects({ branch_id: effectiveBranchId || undefined }),
        duplicateFromPoId && !prefillAppliedRef.current
          ? fetchPurchaseOrderDetail(duplicateFromPoId)
          : Promise.resolve(null),
      ]);
      if (!isCurrent()) return;

      const loadedSuppliers = supRes.ok && supRes.data ? supRes.data.data : [];
      const loadedProducts = prodRes.ok && prodRes.data ? prodRes.data.data : [];
      if (supRes.ok && supRes.data) setSuppliers(loadedSuppliers);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (prodRes.ok && prodRes.data) setProducts(loadedProducts);
      else handleApiError(prodRes.data, "Failed to load product catalog.");
      if (prjRes.ok && prjRes.data) setProjects(prjRes.data.projects);

      if (!prefillAppliedRef.current) {
        prefillAppliedRef.current = true;
        if (dupRes?.ok && dupRes.data?.data) {
          const sourcePo = dupRes.data.data;
          if (sourcePo.supplier_id && loadedSuppliers.some((s) => s.id === sourcePo.supplier_id)) {
            setSupplierId(sourcePo.supplier_id);
          }
          if (sourcePo.notes) {
            setNotes(sourcePo.notes);
          }
          if (sourcePo.lines.length > 0) {
            replaceLines(buildDraftPoLinesFromOrder(sourcePo, loadedProducts));
          }
        } else if (prefillSupplierId && loadedSuppliers.some((s) => s.id === prefillSupplierId)) {
          setSupplierId(prefillSupplierId);
        }
      }
    },
    [effectiveBranchId, handleApiError, duplicateFromPoId, prefillSupplierId, replaceLines],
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
          project_id: projectId || undefined,
          expected_delivery_date: deliveryDate || undefined,
          currency_code: currencyCode,
          exchange_rate: currencyCode === "IDR" ? 1 : Number(exchangeRate) || 1,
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
    projects,
    loadingMaster,
    submittingMode,
    supplierId,
    setSupplierId,
    projectId,
    setProjectId,
    selectedSupplier,
    deliveryDate,
    setDeliveryDate,
    currencyCode,
    setCurrencyCode,
    exchangeRate,
    setExchangeRate,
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
