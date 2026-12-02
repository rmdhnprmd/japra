"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpFormField, ErpTextarea } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface GrnReverseModalProps {
  open: boolean;
  grn: GoodsReceivedNoteDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (grnId: string, reason: string) => Promise<boolean>;
}

interface GrnReverseFormProps {
  grn: GoodsReceivedNoteDto;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (grnId: string, reason: string) => Promise<boolean>;
}

function GrnReverseForm({
  grn,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: GrnReverseFormProps) {
  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setValidationError("Enter a reversal reason of at least 3 characters.");
      return;
    }
    setValidationError(null);
    await onConfirm(grn.id, trimmed);
  }

  const activeError = validationError ?? errorMessage;
  const totalGoodQty = grn.lines.reduce((sum, l) => sum + l.received_qty, 0);

  return (
    <ErpModalFrame
      eyebrow={`${grn.grn_number} · PO ${grn.po_number ?? "—"}`}
      eyebrowTone="danger"
      title="Reverse Goods Received Note"
      onClose={onClose}
      closeDisabled={submitting}
      scrollable={false}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
        <ErpModalError message={activeError} />

        <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
          <p className="font-medium text-ink">
            {grn.supplier_name ?? "Supplier"} · {grn.branch_name ?? "Branch"}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-muted">
            {grn.lines.length} line(s) · Good Qty: {totalGoodQty} · Received{" "}
            {formatDateTimeId(grn.received_at)}
          </p>
        </div>

        <p className="leading-relaxed text-muted">
          Reversing deducts the received stock quantity, records a{" "}
          <span className="font-mono text-ink">GRN_REVERSAL</span> movement, posts a reversing GL
          journal, and restores the remaining PO quantity. Reversal is blocked if the stock has been
          used or if a linked Supplier Bill is submitted or verified.
        </p>

        <ErpFormField htmlFor="grn-reverse-reason" label="Reversal Reason" required>
          <ErpTextarea
            id="grn-reverse-reason"
            name="reason"
            rows={3}
            required
            rounded="xl"
            value={reason}
            disabled={submitting}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="e.g., Wrong quantity entered from Delivery Note DN-001"
          />
        </ErpFormField>

        <ErpModalFooter
          className="mt-2"
          onCancel={onClose}
          cancelLabel="Keep GRN"
          submitting={submitting}
          submitTone="danger"
          submitLabel={submitting ? "Reversing..." : "Reverse GRN"}
        />
      </form>
    </ErpModalFrame>
  );
}

export function GrnReverseModal({
  open,
  grn,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: GrnReverseModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-md"
      ariaLabel={grn ? `Reverse GRN · ${grn.grn_number}` : "Reverse Goods Received Note"}
    >
      {grn ? (
        <GrnReverseForm
          key={grn.id}
          grn={grn}
          submitting={submitting}
          errorMessage={errorMessage}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </ErpModal>
  );
}
