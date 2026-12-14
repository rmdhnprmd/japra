"use client";

import type {
  DebitNoteDto,
  DebitNoteReturnType,
  ProductDto,
} from "@japra/api-contract";
import { useCallback, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import type { UpdateDebitNotePayload } from "@/lib/workspace/workspaceClient";
import { fetchInventoryProducts } from "@/lib/workspace/workspaceClient";
import {
  areDraftDebitNoteLinesEqual,
  calculateDraftDebitNoteTotals,
  createEmptyDebitNoteLine,
  mapDtoLinesToDraftDebitNoteLines,
  serializeDraftDebitNoteLines,
  validateDebitNoteDraftLines,
  type DraftDebitNoteLineState,
} from "./debitNoteLineUtils";

interface UseDebitNoteEditModalStateParams {
  open: boolean;
  debitNote: DebitNoteDto | null;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (dnId: string, payload: UpdateDebitNotePayload) => Promise<boolean>;
}

export function useDebitNoteEditModalState({
  open,
  debitNote,
  errorMessage,
  onClose,
  onSave,
}: UseDebitNoteEditModalStateParams) {
  const isOpen = open && Boolean(debitNote);
  const [returnType, setReturnType] =
    useState<DebitNoteReturnType>("PHYSICAL_RETURN");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [prevDn, setPrevDn] = useState<DebitNoteDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  const { lines, replaceLines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftDebitNoteLineState>({
      createLine: createEmptyDebitNoteLine,
      keyPrefix: "dn-edit-line",
    });

  const branchId = debitNote?.branch_id;

  const loadProducts = useCallback(
    async (isCurrent: () => boolean) => {
      if (!isOpen || !branchId) return;
      const res = await fetchInventoryProducts({ branch_id: branchId });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setProducts(res.data.data);
      }
    },
    [isOpen, branchId],
  );

  const { loading: loadingProducts } = useErpAsyncLoad(loadProducts);

  if (debitNote !== prevDn || isOpen !== prevOpen) {
    setPrevDn(debitNote);
    setPrevOpen(isOpen);
    if (isOpen && debitNote) {
      setReturnType(debitNote.return_type);
      setReason(debitNote.reason ?? "");
      setNotes(debitNote.notes ?? "");
      replaceLines(mapDtoLinesToDraftDebitNoteLines(debitNote.lines ?? []));
      setLocalError(null);
    }
  }

  const totals = calculateDraftDebitNoteTotals(lines);
  const isDirty = debitNote
    ? returnType !== debitNote.return_type ||
      reason.trim() !== (debitNote.reason?.trim() ?? "") ||
      notes.trim() !== (debitNote.notes?.trim() ?? "") ||
      !areDraftDebitNoteLinesEqual(lines, debitNote.lines ?? [])
    : false;

  const canSubmit =
    Boolean(reason.trim()) &&
    validateDebitNoteDraftLines(lines, returnType) === null;

  const itemsSummary = `${lines.length} ${lines.length === 1 ? "line" : "lines"} · ${formatGroupedNumber(totals.totalQty)} ${totals.totalQty === 1 ? "unit" : "units"}`;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!debitNote || !isDirty) return;

    if (!reason.trim()) {
      setLocalError("Enter a return or adjustment reason.");
      return;
    }

    const lineError = validateDebitNoteDraftLines(lines, returnType);
    if (lineError) {
      setLocalError(lineError);
      return;
    }

    setLocalError(null);
    const ok = await onSave(debitNote.id, {
      supplier_id: debitNote.supplier_id,
      supplier_bill_id: debitNote.supplier_bill_id,
      goods_received_note_id: debitNote.goods_received_note_id,
      return_type: returnType,
      reason: reason.trim(),
      notes: notes.trim() || null,
      lines: serializeDraftDebitNoteLines(lines),
    });

    if (ok) {
      onClose();
    }
  }

  return {
    isOpen,
    returnType,
    setReturnType,
    reason,
    setReason: (v: string) => {
      setReason(v);
      if (localError) setLocalError(null);
    },
    notes,
    setNotes,
    products,
    loadingProducts,
    lines,
    addLine,
    updateLine,
    removeLine,
    totals,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError: localError ?? errorMessage,
    handleSubmit,
  };
}
