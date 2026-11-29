"use client";

import type { CustomerDto, ProductDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import {
  calculateDraftSalesTotals,
  createEmptyDraftSalesLine,
  type DraftSalesLineState,
} from "@/components/erp/sales/salesLineUtils";
import { useModuleBranchScope } from "@/components/erp/shared/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/useErpDraftLines";
import {
  useErpDraftSubmit,
  type ErpDraftSubmitMode,
} from "@/components/erp/shared/useErpDraftSubmit";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { fetchCustomers, fetchInventoryProducts } from "@/lib/workspace/workspaceClient";

/**
 * Shared draft state, master-data loader, branch scoping, and line-item helpers
 * for multi-item B2B Sales document creation forms (Quotations and Sales Orders).
 */
export function useSalesDocumentDraft<TAction extends string = "submit">(
  defaultSubmitMode: ErpDraftSubmitMode<TAction> = "draft",
) {
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit<TAction>(feedback, defaultSubmitMode);

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [customerId, setCustomerId] = useState("");
  const [notes, setNotes] = useState("");
  const createLine = useCallback(
    (key: string) => createEmptyDraftSalesLine(key, products, false),
    [products],
  );
  const { lines, setLines, addLine } = useErpDraftLines<DraftSalesLineState>({
    createInitialLines: () => [createEmptyDraftSalesLine("line-1")],
    createLine,
  });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [custRes, prodRes] = await Promise.all([
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      else handleApiError(custRes.data, "Failed to load customers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      else handleApiError(prodRes.data, "Failed to load product catalog.");
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const totals = calculateDraftSalesTotals(lines);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;

  function validateBaseDraft(documentLabel: string): boolean {
    if (!effectiveBranchId) {
      feedback.setErrorMessage(
        `Select a target branch before creating a ${documentLabel}.`,
      );
      return false;
    }
    if (!customerId) {
      feedback.setErrorMessage("Select a customer first.");
      return false;
    }
    if (
      lines.length === 0 ||
      lines.some((l) => !l.product_id || (Number(l.qty) || 0) <= 0)
    ) {
      feedback.setErrorMessage(
        "Select a SKU and enter a quantity greater than 0 on every item.",
      );
      return false;
    }
    return true;
  }

  return {
    branchScope,
    feedback,
    customers,
    products,
    loadingMaster,
    customerId,
    setCustomerId,
    selectedCustomer,
    notes,
    setNotes,
    lines,
    setLines,
    addLine,
    totals,
    selectedItemCount,
    submittingMode,
    setSubmitMode,
    executeDraftOrSubmit,
    validateBaseDraft,
  };
}
