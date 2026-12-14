"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import type { RefObject } from "react";
import {
  SalesDraftCustomerBranchStrip,
  SalesDraftLineItemsSection,
} from "@/components/erp/sales/shared/SalesDraftEditBlocks";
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
import {
  useQuotationEditModalState,
  type UpdateDraftQuotationPayload,
} from "./useQuotationEditModalState";

export type { UpdateDraftQuotationPayload };

interface QuotationEditModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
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
  returnFocusRef,
  onSave,
}: QuotationEditModalProps) {
  const isOpen = open && Boolean(quotation);
  const {
    edit,
    validUntil,
    minValidUntil,
    timezoneAbbr,
    validUntilError,
    notes,
    setNotes,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError,
    handleValidUntilChange,
    handleSubmit,
  } = useQuotationEditModalState({
    isOpen,
    quotation,
    errorMessage,
    onClose,
    onSave,
  });

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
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
                error={validUntilError}
                hint={`Must be today or later (${minValidUntil} ${timezoneAbbr}).`}
              >
                <ErpInput
                  id="edit-quotation-valid-until"
                  type="date"
                  min={minValidUntil}
                  required
                  noMargin
                  disabled={submitting}
                  value={validUntil}
                  onChange={(e) => handleValidUntilChange(e.target.value)}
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
