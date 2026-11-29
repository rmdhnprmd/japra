"use client";

import type { ProductDto, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { validateAndBuildCreditNotePayload } from "@/components/erp/sales/createCreditNoteFormUtils";
import {
  calculateDraftCreditNoteTotals,
  createEmptyDraftCreditNoteLine,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/creditNoteLineUtils";
import { useModuleBranchScope } from "@/components/erp/shared/moduleBranchScope";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/useErpDraftLines";
import {
  useErpDraftSubmit,
  type ErpDraftSubmitMode,
} from "@/components/erp/shared/useErpDraftSubmit";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  createCreditNote,
  fetchInventoryProducts,
  fetchSalesInvoices,
  submitCreditNote,
} from "@/lib/workspace/workspaceClient";

export type CreditNoteSubmitMode = ErpDraftSubmitMode<"submit">;

export function useCreateCreditNoteForm() {
  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit(feedback);

  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [salesInvoiceId, setSalesInvoiceId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const { lines, setLines, addLine } = useErpDraftLines<DraftCreditNoteLineState>({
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

    await executeDraftOrSubmit({
      listHref: "/sales/credit-notes",
      createFallbackError: "Failed to create Credit Note draft.",
      createDocument: () => createCreditNote(validation.payload),
      submitDocument: (createdCn) => submitCreditNote(createdCn.id),
      getDocumentNumber: (createdCn) => createdCn.cn_number,
    });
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
    setLines,
    addLine,
    totals,
    selectedSkuCount,
    submittingMode,
    setSubmitMode,
    handleSubmit,
  };
}
