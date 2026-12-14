"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  areDraftCreditNoteLinesEqual,
  formatCreditNoteItemsSummary,
  serializeDraftCreditNoteLines,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import { useDraftCreditNoteEdit } from "@/components/erp/sales/credit-notes/useDraftCreditNoteEdit";

export interface UpdateDraftCreditNotePayload {
  reason: string;
  notes: string | null;
  lines: ReturnType<typeof serializeDraftCreditNoteLines>;
}

interface UseCreditNoteEditModalStateParams {
  open: boolean;
  creditNote: CreditNoteDto | null;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (
    cnId: string,
    payload: UpdateDraftCreditNotePayload,
  ) => Promise<boolean>;
}

function hasDraftCreditNoteChanges(
  creditNote: CreditNoteDto,
  reason: string,
  notes: string,
  lines: ReadonlyArray<DraftCreditNoteLineState>,
): boolean {
  if (reason.trim() !== (creditNote.reason?.trim() ?? "")) return true;
  if (notes.trim() !== (creditNote.notes?.trim() ?? "")) return true;
  return !areDraftCreditNoteLinesEqual(lines, creditNote.lines ?? []);
}

function areDraftCreditNoteLinesValid(
  lines: ReadonlyArray<DraftCreditNoteLineState>,
): boolean {
  if (lines.length === 0) return false;
  return lines.every((line) => {
    const qty = Number(line.qty);
    const unitPrice = Number(line.unit_price);
    return (
      !Number.isNaN(qty) &&
      qty > 0 &&
      !Number.isNaN(unitPrice) &&
      unitPrice >= 0
    );
  });
}

/** Manages draft Credit Note edit form state, dirty tracking, validation, and submission. */
export function useCreditNoteEditModalState({
  open,
  creditNote,
  errorMessage,
  onClose,
  onSave,
}: UseCreditNoteEditModalStateParams) {
  const isOpen = open && Boolean(creditNote);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [prevCreditNote, setPrevCreditNote] = useState<CreditNoteDto | null>(
    null,
  );
  const [prevOpen, setPrevOpen] = useState(false);

  const edit = useDraftCreditNoteEdit(
    isOpen ? (creditNote?.id ?? null) : null,
    creditNote?.branch_id,
    creditNote?.lines ?? null,
  );

  if (creditNote !== prevCreditNote || isOpen !== prevOpen) {
    setPrevCreditNote(creditNote);
    setPrevOpen(isOpen);
    if (isOpen && creditNote) {
      setReason(creditNote.reason ?? "");
      setNotes(creditNote.notes ?? "");
      setLocalError(null);
    }
  }

  const canSubmit =
    Boolean(reason.trim()) && areDraftCreditNoteLinesValid(edit.lines);
  const isDirty = creditNote
    ? hasDraftCreditNoteChanges(creditNote, reason, notes, edit.lines)
    : false;
  const itemsSummary = formatCreditNoteItemsSummary(
    edit.lines,
    edit.totals.totalQty,
  );

  function handleReasonChange(value: string) {
    setReason(value);
    if (localError) setLocalError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!creditNote || !isDirty) return;

    if (!reason.trim()) {
      setLocalError("Enter a return or adjustment reason.");
      return;
    }

    const lineError = edit.validateLines();
    if (lineError) {
      setLocalError(lineError);
      return;
    }

    setLocalError(null);

    const ok = await onSave(creditNote.id, {
      reason: reason.trim(),
      notes: notes.trim() || null,
      lines: serializeDraftCreditNoteLines(edit.lines),
    });

    if (ok) {
      onClose();
    }
  }

  return {
    isOpen,
    reason,
    notes,
    setNotes,
    handleReasonChange,
    edit,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError: localError ?? errorMessage,
    handleSubmit,
  };
}
