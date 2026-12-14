"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import type { RefObject } from "react";
import { CreditNoteLineItemsEditor } from "@/components/erp/sales/credit-notes/CreditNoteLineItemsEditor";
import {
  useCreditNoteEditModalState,
  type UpdateDraftCreditNotePayload,
} from "@/components/erp/sales/credit-notes/useCreditNoteEditModalState";
import { SalesDraftCustomerBranchStrip } from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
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
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

export type { UpdateDraftCreditNotePayload };

interface CreditNoteEditModalProps {
  open: boolean;
  creditNote: CreditNoteDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onSave: (
    cnId: string,
    payload: UpdateDraftCreditNotePayload,
  ) => Promise<boolean>;
}

/** Sheet modal for editing draft Credit Note reason, line items, and internal notes. */
export function CreditNoteEditModal({
  open,
  creditNote,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onSave,
}: CreditNoteEditModalProps) {
  const {
    isOpen,
    reason,
    notes,
    setNotes,
    handleReasonChange,
    edit,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError,
    handleSubmit,
  } = useCreditNoteEditModalState({
    open,
    creditNote,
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
      title="Edit Draft Credit Note"
      titleId="edit-credit-note-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={creditNote?.cn_number}
          title="Credit Note number is assigned upon creation"
        />
      }
      subtitle="Adjust return reason, credit lines, return conditions, and internal notes before submitting for approval."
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
          incompleteLabel="Complete reason and all credit note lines before saving"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Invoice Reference & Reason"
          description="Customer, source invoice, and branch are fixed on draft Credit Notes; update the return or adjustment reason below."
          className="py-6"
        >
          <SalesDraftCustomerBranchStrip
            customerName={creditNote?.customer_name}
            customerAvatarDataUrl={creditNote?.customer_avatar_data_url}
            referenceItem={{
              label: "Source Invoice",
              value: creditNote?.invoice_number || "—",
              mono: true,
            }}
            branchName={creditNote?.branch_name}
            branchLabel="Branch"
          />

          <div className="mt-5 border-t border-line/70 pt-5">
            <ErpFormField
              htmlFor="edit-cn-reason"
              label="Return / Adjustment Reason"
              required
            >
              <ErpInput
                id="edit-cn-reason"
                name="reason"
                required
                maxLength={500}
                disabled={submitting}
                placeholder="e.g., Damaged carton during transit — returning 2 units"
                value={reason}
                onChange={(e) => handleReasonChange(e.target.value)}
              />
            </ErpFormField>
          </div>
        </ErpSplitFormSection>

        {edit.loadingProducts ? (
          <ErpSplitFormSection
            title="Credit Note Lines"
            description="Loading branch product catalog..."
            className="py-6"
          >
            <ErpStatusBox message="Loading branch product catalog..." />
          </ErpSplitFormSection>
        ) : (
          <CreditNoteLineItemsEditor
            idPrefix="edit-cn"
            title="Credit Note Lines"
            description="Update return conditions, optional SKUs, quantities, unit credit amounts, and PPN rates."
            lines={edit.lines}
            products={edit.products}
            branchId={creditNote?.branch_id}
            submitting={submitting}
            onAddLine={edit.addLine}
            onUpdateLine={edit.updateLine}
            onRemoveLine={edit.removeLine}
          />
        )}

        <ErpSplitNotesSection
          id="edit-cn-notes"
          title="Internal Notes"
          description="Optional. Printed on the Credit Note and visible to warehouse and finance teams."
          label="Notes"
          placeholder="e.g., Coordinate physical return pickup with warehouse receiving dock."
          value={notes}
          onChange={setNotes}
          disabled={submitting}
          className="py-6"
        />

        <ErpSheetTotalsSummary
          subtotal={edit.totals.subtotal}
          discount={0}
          tax={edit.totals.tax}
          total={edit.totals.total}
          itemsSummary={itemsSummary}
        />
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
