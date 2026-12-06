"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { useState } from "react";
import {
  formatSalesDraftItemsSummary,
  SalesDraftCustomerBranchStrip,
  SalesDraftLineItemsSection,
} from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
  areDraftSalesLinesEqual,
  serializeDraftQuotationLines,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetTotalsSummary,
} from "@/components/erp/shared/overlays/ErpSheetModal";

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

function hasDraftQuotationChanges(
  quotation: SalesQuotationDto,
  validUntil: string,
  notes: string,
  lines: DraftSalesLineState[],
): boolean {
  const initialValidUntil = quotation.valid_until?.slice(0, 10) ?? "";
  const initialNotes = quotation.notes?.trim() ?? "";
  if (validUntil !== initialValidUntil) return true;
  if (notes.trim() !== initialNotes) return true;
  return !areDraftSalesLinesEqual(lines, quotation.lines ?? []);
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
  const isOpen = open && Boolean(quotation);
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    isOpen ? (quotation?.id ?? null) : null,
    quotation?.branch_id,
    quotation?.lines ?? null,
  );

  const [prevQuotation, setPrevQuotation] = useState<SalesQuotationDto | null>(
    null,
  );
  const [prevOpen, setPrevOpen] = useState(false);

  if (quotation !== prevQuotation || isOpen !== prevOpen) {
    setPrevQuotation(quotation);
    setPrevOpen(isOpen);
    if (isOpen && quotation) {
      setValidUntil(quotation.valid_until?.slice(0, 10) ?? "");
      setNotes(quotation.notes ?? "");
      setLocalError(null);
    }
  }

  const canSubmit =
    Boolean(validUntil) &&
    edit.lines.length > 0 &&
    edit.lines.every((l) => Boolean(l.product_id) && Number(l.qty) > 0);

  const isDirty = quotation
    ? hasDraftQuotationChanges(quotation, validUntil, notes, edit.lines)
    : false;

  const itemsSummary = formatSalesDraftItemsSummary(
    edit.lines,
    edit.totals.totalQty,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quotation || !isDirty) return;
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
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Edit Draft Quotation"
      titleId="edit-quotation-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={quotation?.quotation_number}
          title="Quotation number is assigned upon creation"
        />
      }
      subtitle="Update quotation validity, line items, pricing, and commercial terms."
      panelClassName="w-full max-w-4xl"
      errorMessage={displayError}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={edit.loadingProducts || !canSubmit || !isDirty}
      submitLabel={submitting ? "Saving Draft..." : "Save Draft"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isDirty}
          incompleteLabel="Select a validity date and complete all line items"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Customer & Validity"
          description="Customer and issuing branch are fixed on draft quotations; adjust the validity date below."
          className="py-6"
        >
          <SalesDraftCustomerBranchStrip
            customerName={quotation?.customer_name}
            customerAvatarDataUrl={quotation?.customer_avatar_data_url}
            branchName={quotation?.branch_name}
            branchLabel="Issuing Branch"
          />

          <div className="mt-5 border-t border-line/70 pt-5">
            <div className="sm:max-w-xs">
              <ErpFormField
                htmlFor="edit-quotation-valid-until"
                label="Valid Until"
                required
              >
                <ErpInput
                  id="edit-quotation-valid-until"
                  type="date"
                  required
                  noMargin
                  disabled={submitting}
                  value={validUntil}
                  onChange={(e) => {
                    setValidUntil(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  className={ERP_SPLIT_INPUT_CLASS}
                />
              </ErpFormField>
            </div>
          </div>
        </ErpSplitFormSection>

        <SalesDraftLineItemsSection
          idPrefix="edit-quotation"
          title="Quotation Items"
          description="Update SKUs, quantities, UoM, unit prices, discounts, and PPN rates."
          loadingProducts={edit.loadingProducts}
          lines={edit.lines}
          products={edit.products}
          branchId={quotation?.branch_id}
          submitting={submitting}
          onAddLine={edit.addLine}
          onUpdateLine={edit.updateLine}
          onRemoveLine={edit.removeLine}
        />

        <ErpSplitNotesSection
          id="edit-quotation-notes"
          title="Notes & Quotation Terms"
          description="Optional delivery conditions, validity remarks, or commercial terms printed on the quotation."
          label="Quotation Terms"
          placeholder="e.g., Price includes Jakarta delivery; valid for 7 days from issue date."
          value={notes}
          onChange={setNotes}
          disabled={submitting}
          className="py-6"
        />

        <ErpSheetTotalsSummary
          subtotal={edit.totals.subtotal}
          discount={edit.totals.discount}
          tax={edit.totals.tax}
          total={edit.totals.total}
          itemsSummary={itemsSummary}
        />
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
