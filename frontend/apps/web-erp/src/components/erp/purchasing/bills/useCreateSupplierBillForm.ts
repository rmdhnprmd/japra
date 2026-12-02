"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { useMemo, useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { createSupplierBill, submitSupplierBill } from "@/lib/workspace/workspaceClient";
import {
  defaultSupplierBillDueDate,
  isUntouchedSingleBillLine,
  validateAndBuildSupplierBillPayload,
} from "./createSupplierBillFormUtils";
import {
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  type DraftBillLineState,
} from "./supplierBillLineUtils";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpDraftSubmit } from "@/components/erp/shared/hooks/useErpDraftSubmit";
import { useSupplierBillMasterData } from "./useSupplierBillMasterData";

export function useCreateSupplierBillForm() {
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } =
    useErpDraftSubmit(feedback);

  const { suppliers, linkableOrders, loadingMaster } = useSupplierBillMasterData(
    effectiveBranchId,
    handleApiError,
  );

  const [supplierId, setSupplierId] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState("");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [dueDate, setDueDate] = useState(() => defaultSupplierBillDueDate(30));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const { lines, allocateKey, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftBillLineState>({
      createLine: createEmptyBillLine,
      keyPrefix: "bill-line",
    });

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const selectedPo = useMemo(
    () => linkableOrders.find((po) => po.id === poId) ?? null,
    [linkableOrders, poId],
  );

  function handleSupplierChange(nextSupplierId: string) {
    setSupplierId(nextSupplierId);
    if (!dueDateTouched) {
      const sup = suppliers.find((s) => s.id === nextSupplierId);
      if (sup) {
        setDueDate(defaultSupplierBillDueDate(sup.payment_terms_days));
      }
    }
  }

  function applyPoLines(po: PurchaseOrderDto) {
    if (po.lines.length === 0) return;
    replaceLines(buildDraftBillLinesFromPo(po, allocateKey));
  }

  function handlePoChange(nextPoId: string) {
    setPoId(nextPoId);
    const po = linkableOrders.find((item) => item.id === nextPoId);
    if (!po) return;

    if (po.supplier_id) {
      handleSupplierChange(po.supplier_id);
    }

    if (isUntouchedSingleBillLine(lines) && po.lines.length > 0) {
      applyPoLines(po);
    }
  }

  function handleDueDateChange(nextDate: string) {
    setDueDateTouched(true);
    setDueDate(nextDate);
  }

  const totals = useMemo(() => calculateDraftBillTotals(lines), [lines]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildSupplierBillPayload({
      effectiveBranchId,
      supplierId,
      poId,
      vendorInvoiceNo,
      taxInvoiceNo,
      dueDate,
      notes,
      lines,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    await executeDraftOrSubmit({
      listHref: "/purchasing/bills",
      createFallbackError: "Failed to create draft supplier bill.",
      createDocument: () => createSupplierBill(validation.payload),
      submitDocument: (createdBill) => submitSupplierBill(createdBill.id),
      getDocumentNumber: (createdBill) => createdBill.bill_number,
    });
  }

  return {
    feedback,
    branchScope,
    suppliers,
    linkableOrders,
    loadingMaster,
    submittingMode,
    supplierId,
    selectedSupplier,
    poId,
    selectedPo,
    vendorInvoiceNo,
    setVendorInvoiceNo,
    taxInvoiceNo,
    setTaxInvoiceNo,
    dueDate,
    notes,
    setNotes,
    lines,
    totals,
    handleSupplierChange,
    handlePoChange,
    applyPoLines,
    handleDueDateChange,
    addLine,
    updateLine,
    removeLine,
    setSubmitMode,
    handleSubmit,
  };
}
