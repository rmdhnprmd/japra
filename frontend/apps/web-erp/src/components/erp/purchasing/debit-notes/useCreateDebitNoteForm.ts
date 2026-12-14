"use client";

import type {
  DebitNoteReturnType,
  SupplierBillDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { ErpDraftSubmitMode } from "@/components/erp/shared/hooks/useErpDraftSubmit";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createDebitNote, submitDebitNote } from "@/lib/workspace/workspaceClient";
import {
  buildCreateDebitNoteValidationError,
  calculateDraftDebitNoteTotals,
  createEmptyDebitNoteLine,
  isBlankDebitNoteDraftLineList,
  mapBillLinesToDebitNoteLines,
  serializeDraftDebitNoteLines,
  type DraftDebitNoteLineState,
} from "./debitNoteLineUtils";
import { useCreateDebitNoteMasterData } from "./useCreateDebitNoteMasterData";

export type DebitNoteSubmitMode = ErpDraftSubmitMode<"submit">;

export function useCreateDebitNoteForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialBillId = searchParams.get("bill_id") ?? "";
  const prefillAppliedRef = useRef(false);

  const branchScope = useModuleBranchScope();
  const feedback = useErpFeedback();
  const { effectiveBranchId } = branchScope;
  const [submittingMode, setSubmittingMode] =
    useState<DebitNoteSubmitMode | null>(null);
  const submitModeRef = useRef<DebitNoteSubmitMode>("draft");

  const [supplierId, setSupplierId] = useState("");
  const [returnType, setReturnType] =
    useState<DebitNoteReturnType>("PHYSICAL_RETURN");
  const [supplierBillId, setSupplierBillId] = useState("");
  const [grnId, setGrnId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const { lines, allocateKey, replaceLines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftDebitNoteLineState>({
      createLine: createEmptyDebitNoteLine,
      keyPrefix: "dn-line",
    });

  const handlePrefillBill = useCallback(
    (bill: SupplierBillDto) => {
      if (prefillAppliedRef.current) return;
      prefillAppliedRef.current = true;
      setSupplierId(bill.supplier_id);
      setSupplierBillId(bill.id);
      replaceLines(mapBillLinesToDebitNoteLines(bill, allocateKey));
    },
    [allocateKey, replaceLines],
  );

  const master = useCreateDebitNoteMasterData({
    effectiveBranchId,
    initialBillId,
    handleApiError: feedback.handleApiError,
    onPrefillBill: handlePrefillBill,
  });

  const selectedSupplier = useMemo(() => master.suppliers.find((s) => s.id === supplierId) ?? null, [master.suppliers, supplierId]);
  const filteredBills = useMemo(() => (supplierId ? master.bills.filter((b) => b.supplier_id === supplierId) : master.bills), [master.bills, supplierId]);
  const selectedBill = useMemo(() => master.bills.find((b) => b.id === supplierBillId) ?? null, [master.bills, supplierBillId]);
  const filteredGrns = useMemo(() => (supplierId ? master.grns.filter((g) => !g.supplier_id || g.supplier_id === supplierId) : master.grns), [master.grns, supplierId]);

  function handleSupplierChange(nextSupplierId: string) {
    setSupplierId(nextSupplierId);
    setSupplierBillId((prev) => (master.bills.some((b) => b.id === prev && b.supplier_id === nextSupplierId) ? prev : ""));
    setGrnId((prev) => (master.grns.some((g) => g.id === prev && (!g.supplier_id || g.supplier_id === nextSupplierId)) ? prev : ""));
  }

  function handleBillChange(nextBillId: string) {
    setSupplierBillId(nextBillId);
    const bill = master.bills.find((b) => b.id === nextBillId);
    if (!bill) return;
    if (!supplierId) setSupplierId(bill.supplier_id);
    if (isBlankDebitNoteDraftLineList(lines)) replaceLines(mapBillLinesToDebitNoteLines(bill, allocateKey));
  }

  const totals = calculateDraftDebitNoteTotals(lines);
  const selectedSkuCount = lines.filter((l) => Boolean(l.product_id)).length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = buildCreateDebitNoteValidationError({
      effectiveBranchId,
      supplierId,
      reason,
      lines,
      returnType,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);
    try {
      const createRes = await createDebitNote({
        branch_id: effectiveBranchId,
        supplier_id: supplierId,
        supplier_bill_id: supplierBillId || null,
        goods_received_note_id: grnId || null,
        return_type: returnType,
        reason: reason.trim(),
        notes: notes.trim() || null,
        lines: serializeDraftDebitNoteLines(lines),
      });
      if (!createRes.ok || !createRes.data?.data) {
        feedback.handleApiError(createRes.data, "Failed to create Debit Note draft.");
        return;
      }

      const created = createRes.data.data;
      if (mode === "submit") {
        const subRes = await submitDebitNote(created.id);
        const queryMode = subRes.ok ? "submitted" : "submit_failed";
        router.push(
          `/purchasing/debit-notes?created=${encodeURIComponent(created.dn_number)}&mode=${queryMode}`,
        );
        return;
      }

      router.push(
        `/purchasing/debit-notes?created=${encodeURIComponent(created.dn_number)}&mode=draft`,
      );
    } finally {
      setSubmittingMode(null);
    }
  }

  return {
    branchScope,
    feedback,
    loadingMaster: master.loading,
    suppliers: master.suppliers,
    selectedSupplier,
    supplierId,
    handleSupplierChange,
    returnType,
    setReturnType,
    filteredBills,
    supplierBillId,
    selectedBill,
    handleBillChange,
    handleLoadBillLines: () => {
      if (selectedBill) replaceLines(mapBillLinesToDebitNoteLines(selectedBill, allocateKey));
    },
    filteredGrns,
    grnId,
    setGrnId,
    products: master.products,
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
    setSubmitMode: (mode: DebitNoteSubmitMode) => {
      submitModeRef.current = mode;
    },
    handleSubmit,
  };
}
