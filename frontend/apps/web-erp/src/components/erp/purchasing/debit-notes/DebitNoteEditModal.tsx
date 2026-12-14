"use client";

import type { DebitNoteDto, DebitNoteReturnType } from "@japra/api-contract";
import { Check } from "lucide-react";
import type { RefObject } from "react";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetTotalsSummary,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import type { UpdateDebitNotePayload } from "@/lib/workspace/workspaceClient";
import { DebitNoteLineItemsEditor } from "./DebitNoteLineItemsEditor";
import { useDebitNoteEditModalState } from "./useDebitNoteEditModalState";

interface DebitNoteEditModalProps {
  open: boolean;
  debitNote: DebitNoteDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onSave: (dnId: string, payload: UpdateDebitNotePayload) => Promise<boolean>;
}

export function DebitNoteEditModal({
  open,
  debitNote,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onSave,
}: DebitNoteEditModalProps) {
  const vm = useDebitNoteEditModalState({
    open,
    debitNote,
    errorMessage,
    onClose,
    onSave,
  });

  return (
    <ErpSheetModal
      open={vm.isOpen}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title="Edit Draft Debit Note"
      titleId="edit-debit-note-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={debitNote?.dn_number}
          title="Debit Note number is assigned upon creation"
        />
      }
      subtitle="Adjust return type, reason, line items, and notes before submitting for approval."
      panelClassName="w-full max-w-4xl"
      errorMessage={vm.displayError}
      onSubmit={vm.handleSubmit}
      submitting={submitting}
      submitDisabled={vm.loadingProducts || !vm.canSubmit || !vm.isDirty}
      submitLabel={submitting ? "Saving Draft..." : "Save Draft"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={vm.canSubmit}
          isDirty={vm.isDirty}
          incompleteLabel="Complete reason and all Debit Note lines before saving"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Return Type & Reason"
          description="Supplier, branch, and reference links remain locked on draft edit; adjust handling mode and reason below."
          className="py-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="edit-dn-return-type" label="Return Type" required>
              <ErpSelect
                id="edit-dn-return-type"
                name="return_type"
                disabled={submitting}
                value={vm.returnType}
                onChange={(e) =>
                  vm.setReturnType(e.target.value as DebitNoteReturnType)
                }
              >
                <option value="PHYSICAL_RETURN">
                  Physical Return (Warehouse Dispatch + AP Debit)
                </option>
                <option value="PRICE_ADJUSTMENT">
                  Price Adjustment (AP / Supplier Credit Only)
                </option>
              </ErpSelect>
            </ErpFormField>

            <ErpFormField htmlFor="edit-dn-supplier" label="Supplier">
              <ErpInput
                id="edit-dn-supplier"
                value={debitNote?.supplier_name ?? "Supplier"}
                disabled
              />
            </ErpFormField>

            <ErpFormField
              htmlFor="edit-dn-reason"
              label="Return / Adjustment Reason"
              required
              className="sm:col-span-2"
            >
              <ErpInput
                id="edit-dn-reason"
                name="reason"
                required
                maxLength={255}
                disabled={submitting}
                value={vm.reason}
                onChange={(e) => vm.setReason(e.target.value)}
                placeholder="e.g., Damaged carton received, or agreed supplier price rebate"
              />
            </ErpFormField>
          </div>
        </ErpSplitFormSection>

        {vm.loadingProducts ? (
          <ErpSplitFormSection
            title="Debit Note Lines"
            description="Loading branch product catalog..."
            className="py-6"
          >
            <ErpStatusBox message="Loading branch product catalog..." />
          </ErpSplitFormSection>
        ) : (
          <DebitNoteLineItemsEditor
            idPrefix="edit-dn"
            title="Debit Note Lines"
            returnType={vm.returnType}
            lines={vm.lines}
            products={vm.products}
            branchId={debitNote?.branch_id}
            submitting={submitting}
            onAddLine={vm.addLine}
            onUpdateLine={vm.updateLine}
            onRemoveLine={vm.removeLine}
          />
        )}

        <ErpSplitNotesSection
          id="edit-dn-notes"
          title="Internal Notes"
          description="Optional. Printed on the Debit Note and visible to warehouse and finance teams."
          label="Notes"
          placeholder="Warehouse dispatch note, vendor RMA code, or AP reconciliation note..."
          value={vm.notes}
          onChange={vm.setNotes}
          disabled={submitting}
          className="py-6"
        />

        <ErpSheetTotalsSummary
          subtotal={vm.totals.subtotal}
          discount={0}
          tax={vm.totals.tax}
          total={vm.totals.total}
          itemsSummary={vm.itemsSummary}
        />
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
