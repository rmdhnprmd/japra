"use client";

import type { ProductDto, SalesInvoiceDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { validateAndBuildCreditNotePayload } from "@/components/erp/sales/credit-notes/createCreditNoteFormUtils";
import {
  calculateDraftCreditNoteTotals,
  createEmptyDraftCreditNoteLine,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { ErpDraftSubmitMode } from "@/components/erp/shared/hooks/useErpDraftSubmit";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import {
  createCreditNote,
  fetchInventoryProducts,
  fetchSalesInvoices,
  submitCreditNote,
} from "@/lib/workspace/workspaceClient";

export type CreditNoteSubmitMode = ErpDraftSubmitMode<"submit">;

export function useCreateCreditNoteForm() {
  const router = useRouter();
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { effectiveBranchId } = branchScope;
  const [submittingMode, setSubmittingMode] =
    useState<CreditNoteSubmitMode | null>(null);
  const submitModeRef = useRef<CreditNoteSubmitMode>("draft");

  function setSubmitMode(mode: CreditNoteSubmitMode) {
    submitModeRef.current = mode;
  }

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [salesInvoiceId, setSalesInvoiceId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const { lines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftCreditNoteLineState>({
      createLine: createEmptyDraftCreditNoteLine,
      keyPrefix: "cn-line",
    });

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [invRes, prodRes] = await Promise.all([
        fetchSalesInvoices(effectiveBranchId || undefined),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;

      if (invRes.ok && invRes.data) {
        const creditable = invRes.data.data.filter(
          (inv) => !["DRAFT", "VOIDED"].includes(inv.status),
        );
        setInvoices(creditable);
        setSalesInvoiceId((prev) =>
          creditable.some((inv) => inv.id === prev) ? prev : "",
        );
      } else {
        handleApiError(invRes.data, "Failed to load creditable invoices.");
      }

      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load product catalog.");
      }
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === salesInvoiceId) ?? null,
    [invoices, salesInvoiceId],
  );

  const totals = calculateDraftCreditNoteTotals(lines);
  const selectedSkuCount = lines.filter((line) =>
    Boolean(line.product_id),
  ).length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildCreditNotePayload({
      effectiveBranchId,
      salesInvoiceId,
      reason,
      notes,
      lines,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);

    try {
      const createRes = await createCreditNote(validation.payload);
      if (!createRes.ok || !createRes.data?.data) {
        feedback.handleApiError(
          createRes.data,
          "Failed to create Credit Note draft.",
        );
        return;
      }

      const created = createRes.data.data;
      if (mode === "submit") {
        await submitCreditNote(created.id);
      }

      router.push(`/sales/credit-notes/${created.id}`);
    } finally {
      setSubmittingMode(null);
    }
  }

  return {
    branchScope,
    feedback,
    invoices,
    products,
    loadingMaster,
    salesInvoiceId,
    setSalesInvoiceId,
    selectedInvoice,
    reason,
    setReason,
    notes,
    setNotes,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    selectedSkuCount,
    submittingMode,
    setSubmitMode,
    handleSubmit,
  };
}
