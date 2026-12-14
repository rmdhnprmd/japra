"use client";

import {
  CheckCircle2,
  Landmark,
  PackageMinus,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { RefObject } from "react";
import { DebitNoteCancelModal } from "./DebitNoteCancelModal";
import { DebitNoteEditModal } from "./DebitNoteEditModal";
import { DebitNotePrintModal } from "./DebitNotePrintModal";
import {
  DebitNoteLifecycleConfirmModal,
  type DebitNoteDetailViewState,
} from "./DebitNoteTransitionModal";

export function DebitNoteDetailModals({
  vm,
  actionsTriggerRef,
}: {
  vm: DebitNoteDetailViewState;
  actionsTriggerRef?: RefObject<HTMLElement | null>;
}) {
  const isPhysicalReturn = vm.debitNote?.return_type === "PHYSICAL_RETURN";

  return (
    <>
      <DebitNoteLifecycleConfirmModal
        open={vm.submitTarget.open}
        target={vm.submitTarget.target}
        onClose={() => {
          vm.setModalError(null);
          vm.submitTarget.close();
        }}
        onExited={vm.submitTarget.clear}
        onConfirm={() => void vm.handleConfirmSubmit()}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        title="Submit Debit Note for Approval"
        titleId="dn-submit-approval-title"
        cancelLabel="Keep Draft"
        confirmLabel={vm.submitting ? "Submitting..." : "Submit Debit Note"}
        confirmIcon={<Send className="size-3.5" aria-hidden />}
        footerNote="Status → PENDING APPROVAL"
        errorTitle="Unable to Submit Debit Note"
        body={() => (
          <p className="text-[13px] leading-relaxed text-muted">
            This draft will be locked from editing and routed to the Approval
            Inbox for review.
          </p>
        )}
        governanceIcon={ShieldCheck}
        governanceTone="accent"
        governanceTitle="Approval & SoD Workflow"
        governanceBody={
          isPhysicalReturn
            ? "Once approved, Warehouse staff must dispatch physical goods before Accountant can post the AP debit adjustment."
            : "Once approved, Accountant can post the AP debit and Supplier Credit ledger adjustment."
        }
      />

      <DebitNoteLifecycleConfirmModal
        open={vm.dispatchTarget.open}
        target={vm.dispatchTarget.target}
        onClose={() => {
          vm.setModalError(null);
          vm.dispatchTarget.close();
        }}
        onExited={vm.dispatchTarget.clear}
        onConfirm={() => void vm.handleConfirmDispatch()}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        title="Dispatch Physical Return"
        titleId="dn-dispatch-return-title"
        cancelLabel="Cancel"
        confirmLabel={vm.submitting ? "Dispatching..." : "Dispatch Return"}
        confirmIcon={<PackageMinus className="size-3.5" aria-hidden />}
        footerNote="Inventory → PURCHASE_RETURN"
        errorTitle="Unable to Dispatch Return"
        body={() => (
          <p className="text-[13px] leading-relaxed text-muted">
            Deducts returned SKU quantities from branch inventory at current
            moving-average cost and posts GL entry (DR 2105 GRN Clearing, CR 1130
            Inventory).
          </p>
        )}
        governanceIcon={ShieldCheck}
        governanceTone="accent"
        governanceTitle="Warehouse Dispatch"
        governanceBody="Stock deduction is irreversible. After dispatch, Finance can post the Supplier Bill debit or Supplier Credit."
      />

      <DebitNoteLifecycleConfirmModal
        open={vm.postTarget.open}
        target={vm.postTarget.target}
        onClose={() => {
          vm.setModalError(null);
          vm.postTarget.close();
        }}
        onExited={vm.postTarget.clear}
        onConfirm={() => void vm.handleConfirmPost()}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        title="Post Debit Note Adjustment"
        titleId="dn-post-adjustment-title"
        cancelLabel="Cancel"
        confirmLabel={vm.submitting ? "Posting..." : "Post Adjustment"}
        confirmIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
        footerNote="Irreversible · Status POSTED"
        errorTitle="Unable to Post Adjustment"
        body={(dn) => (
          <p className="text-[13px] leading-relaxed text-muted">
            Records Finance GL entries reducing Accounts Payable against{" "}
            <span className="font-mono text-[12px] font-medium text-ink">
              {dn.bill_number ?? "Supplier Credit Receivable (1125)"}
            </span>
            . Any excess over open AP is recorded as Supplier Credit.
          </p>
        )}
        governanceIcon={Landmark}
        governanceTone="warning"
        governanceTitle="Permanent Ledger Entry"
        governanceBody="Finance journal posting cannot be undone. Verify all line amounts and PPN before continuing."
      />

      <DebitNoteEditModal
        open={vm.editTarget.open}
        debitNote={vm.editTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.editTarget.close();
        }}
        onExited={vm.editTarget.clear}
        onSave={vm.handleUpdateDraft}
        returnFocusRef={actionsTriggerRef}
      />

      <DebitNotePrintModal
        open={vm.printTarget.open}
        debitNote={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
        returnFocusRef={actionsTriggerRef}
      />

      <DebitNoteCancelModal
        open={vm.cancelTarget.open}
        debitNote={vm.cancelTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.cancelTarget.close();
        }}
        onExited={vm.cancelTarget.clear}
        onConfirm={vm.handleCancelDraft}
        returnFocusRef={actionsTriggerRef}
      />
    </>
  );
}
