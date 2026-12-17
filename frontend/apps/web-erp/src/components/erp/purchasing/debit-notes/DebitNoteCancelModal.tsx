"use client";

import type { DebitNoteDto } from "@japra/api-contract";
import { useState, type RefObject } from "react";
import {
  ErpDraftCancelModal,
  type ErpDraftCancelSummary,
} from "@/components/erp/shared/documents/ErpDraftCancelModal";
import { formatReturnTypeLabel } from "./debitNoteUtils";

interface DebitNoteCancelModalProps {
  open: boolean;
  debitNote: DebitNoteDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onConfirm: (dnId: string, reason?: string) => Promise<boolean>;
}

function buildDebitNoteCancelSummary(
  debitNote: DebitNoteDto | null,
): ErpDraftCancelSummary | null {
  if (!debitNote) return null;

  return {
    id: debitNote.id,
    documentNumber: debitNote.dn_number,
    documentLabel: "Debit Note",
    shortLabel: "DN",
    partyName: debitNote.supplier_name?.trim() || "Supplier",
    branchName: debitNote.branch_name?.trim() || "Branch",
    lineCount: debitNote.lines.length,
    totalAmount: debitNote.total_amount,
    lockDescription: "locked from editing or approval submission",
    extraSummaryItem: {
      label: "Return Type",
      value: formatReturnTypeLabel(debitNote.return_type),
      tone: "muted",
    },
  };
}

export function DebitNoteCancelModal({
  open,
  debitNote,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onConfirm,
}: DebitNoteCancelModalProps) {
  const [reason, setReason] = useState("");

  function handleExited() {
    setReason("");
    onExited?.();
  }

  return (
    <ErpDraftCancelModal
      open={open}
      summary={buildDebitNoteCancelSummary(debitNote)}
      titleId="debit-note-cancel-modal-title"
      submitting={submitting}
      errorMessage={errorMessage}
      reasonField={{
        id: "dn-cancel-reason",
        label: "Cancellation Reason (Optional)",
        value: reason,
        onChange: setReason,
        maxLength: 500,
        required: false,
        placeholder:
          "e.g., Replaced by corrected Debit Note or supplier resolved directly",
      }}
      onClose={onClose}
      onExited={handleExited}
      returnFocusRef={returnFocusRef}
      onConfirm={(dnId) => onConfirm(dnId, reason.trim() || undefined)}
    />
  );
}
