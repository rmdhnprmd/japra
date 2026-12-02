"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { useState } from "react";
import { SalesLineItemsEditor } from "@/components/erp/sales/shared/SalesLineItemsEditor";
import { SalesTotalsBreakdown } from "@/components/erp/sales/shared/SalesTotalsBreakdown";
import { serializeDraftQuotationLines } from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";
import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

export interface UpdateDraftQuotationPayload {
  valid_until: string;
  notes: string | null;
  lines: ReturnType<typeof serializeDraftQuotationLines>;
}

interface QuotationEditModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (
    quotationId: string,
    payload: UpdateDraftQuotationPayload,
  ) => Promise<boolean>;
}

export function QuotationEditModal({
  open,
  quotation,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: QuotationEditModalProps) {
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    quotation?.id ?? null,
    quotation?.branch_id,
    quotation?.lines ?? null,
  );

  const [prevQuotation, setPrevQuotation] = useState<SalesQuotationDto | null>(null);

  if (quotation !== prevQuotation) {
    setPrevQuotation(quotation);
    if (quotation) {
      setValidUntil(quotation.valid_until?.slice(0, 10) ?? "");
      setNotes(quotation.notes ?? "");
      setLocalError(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quotation) return;
    if (!validUntil) {
      setLocalError("Specify a validity date.");
      return;
    }
    const lineError = edit.validateLines();
    if (lineError) {
      setLocalError(lineError);
      return;
    }
    setLocalError(null);

    const ok = await onSave(quotation.id, {
      valid_until: validUntil,
      notes: notes.trim() || null,
      lines: serializeDraftQuotationLines(edit.lines),
    });
    if (ok) {
      onClose();
    }
  }

  const displayError = localError ?? errorMessage;

  return (
    <ErpModal
      open={open && Boolean(quotation)}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-quotation-modal-title"
      panelClassName="w-full max-w-4xl"
    >
      <ErpModalFrame
        title={`Edit Draft Quotation ${quotation?.quotation_number ?? ""}`.trim()}
        titleId="edit-quotation-modal-title"
        subtitle={
          <>
            {quotation?.customer_name ?? "Customer"}
            {quotation?.branch_name ? ` · ${quotation.branch_name}` : ""}
          </>
        }
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          <ErpModalError message={displayError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="edit-quotation-valid-until"
              label="Valid Until *"
            >
              <ErpInput
                id="edit-quotation-valid-until"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                required
              />
            </ErpFormField>

            <ErpFormField htmlFor="edit-quotation-notes" label="Notes">
              <ErpTextarea
                id="edit-quotation-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional payment or delivery notes..."
              />
            </ErpFormField>
          </div>

          {edit.loadingProducts ? (
            <ErpStatusBox message="Loading branch product catalog..." />
          ) : (
            <SalesLineItemsEditor
              idPrefix="edit-quotation"
              title="Quotation Items"
              lines={edit.lines}
              products={edit.products}
              branchId={quotation?.branch_id}
              submitting={submitting}
              onAddLine={edit.addLine}
              onUpdateLine={edit.updateLine}
              onRemoveLine={edit.removeLine}
            />
          )}

          <div className="border-t border-line/70 pt-4">
            <SalesTotalsBreakdown totals={edit.totals} />
          </div>

          <ErpModalFooter
            onCancel={onClose}
            submitting={submitting}
            submitDisabled={edit.loadingProducts}
            submitLabel={submitting ? "Saving..." : "Save Draft"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
