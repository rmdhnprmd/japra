"use client";

import type { DebitNoteDto } from "@japra/api-contract";
import { Ban, ShieldAlert } from "lucide-react";
import { useState, type RefObject } from "react";
import {
  ErpSheetConfirmModal,
  ErpSheetReasonField,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";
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

  const summaryItems: ErpSheetSummaryItem[] = debitNote
    ? [
        {
          label: "Draft Total",
          value: formatIdr(debitNote.total_amount),
          mono: true,
        },
        {
          label: "Return Type",
          value: formatReturnTypeLabel(debitNote.return_type),
          tone: "muted",
        },
        {
          label: "Line Items",
          value: `${debitNote.lines.length} ${debitNote.lines.length === 1 ? "item" : "items"}`,
          mono: true,
          tone: "muted",
        },
      ]
    : [];

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(debitNote)}
      onClose={onClose}
      onExited={handleExited}
      returnFocusRef={returnFocusRef}
      title="Cancel Draft Debit Note"
      titleId="debit-note-cancel-modal-title"
      code={debitNote?.dn_number}
      codeTitle="Debit Note number"
      subtitle={
        debitNote
          ? `${debitNote.supplier_name?.trim() || "Supplier"} · ${debitNote.branch_name?.trim() || "Branch"}`
          : undefined
      }
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      cancelLabel="Keep Draft"
      confirmLabel={submitting ? "Cancelling..." : "Cancel Draft DN"}
      confirmIcon={<Ban className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Irreversible · Status CANCELLED"
      errorTitle="Unable to Cancel Draft"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (debitNote) return onConfirm(debitNote.id, reason.trim() || undefined);
      }}
    >
      {debitNote ? (
        <>
          <section className="pb-5">
            <ErpSheetSummaryStrip items={summaryItems} />
          </section>

          <section className="py-5 space-y-4">
            <p className="text-[13px] leading-relaxed text-muted">
              This draft Debit Note will be marked{" "}
              <span className="font-mono text-[12px] font-semibold text-danger-ink">
                CANCELLED
              </span>{" "}
              and locked from editing or approval submission.
            </p>
            <ErpSheetReasonField
              id="dn-cancel-reason"
              label="Cancellation Reason (Optional)"
              value={reason}
              onChange={setReason}
              maxLength={500}
              required={false}
              disabled={submitting}
              placeholder="e.g., Replaced by corrected Debit Note or supplier resolved directly"
            />
          </section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={ShieldAlert}
              tone="warning"
              title="Audit Trail Preserved"
            >
              Cancellation cannot be undone. Its document number remains archived in
              the audit trail and will not be reused.
            </ErpGovernanceNote>
          </section>
        </>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
