"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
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
    <form
      onSubmit={handleSubmit}
      className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl"
    >
      <div className="flex items-start justify-between border-b border-line pb-3">
        <div>
          <p className="font-mono text-[11px] font-semibold text-danger-ink">
            {grn.grn_number} · PO {grn.po_number ?? "—"}
          </p>
          <h2 className="font-display text-base font-semibold text-ink">
            Reverse Goods Received Note
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
        >
          Close
        </button>
      </div>

      <div className="mt-4 space-y-3 text-xs">
        {activeError ? (
          <div className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-danger-ink">
            {activeError}
          </div>
        ) : null}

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

        <label htmlFor="grn-reverse-reason" className="block">
          <span className="mb-1 block font-medium text-ink">
            Reversal Reason <span className="text-danger-ink">*</span>
          </span>
          <textarea
            id="grn-reverse-reason"
            name="reason"
            rows={3}
            required
            value={reason}
            disabled={submitting}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="e.g., Wrong quantity entered from Delivery Note DN-001"
            className="w-full rounded-xl border border-line-strong bg-bg px-3 py-2 text-xs text-ink outline-none focus:border-accent disabled:opacity-50"
          />
        </label>
      </div>

      <div className="mt-5 flex justify-end gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
        >
          Keep GRN
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg border border-danger-border bg-danger-soft px-4 py-2 text-xs font-semibold text-danger-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Reversing..." : "Reverse GRN"}
        </button>
      </div>
    </form>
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
