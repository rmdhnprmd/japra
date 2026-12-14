"use client";

import { CheckCircle2, Landmark, Send, ShieldCheck } from "lucide-react";
import type { RefObject } from "react";
import {
  buildCreditNoteCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { CreditNoteEditModal } from "./CreditNoteEditModal";
import { CreditNotePrintModal } from "./CreditNotePrintModal";
import {
  CreditNoteLifecycleConfirmModal,
  type CreditNoteDetailViewState,
} from "./CreditNoteTransitionModal";

export function CreditNoteDetailModals({
  vm,
  actionsTriggerRef,
}: {
  vm: CreditNoteDetailViewState;
  actionsTriggerRef?: RefObject<HTMLElement | null>;
}) {
  return (
    <>
      <CreditNoteLifecycleConfirmModal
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
        title="Submit Credit Note for Approval"
        titleId="cn-submit-approval-title"
        cancelLabel="Keep Draft"
        confirmLabel={vm.submitting ? "Submitting..." : "Submit Credit Note"}
        confirmIcon={<Send className="size-3.5" aria-hidden />}
        footerNote="Status → PENDING APPROVAL"
        errorTitle="Unable to Submit Credit Note"
        body={() => (
          <p className="text-[13px] leading-relaxed text-muted">
            This draft will be locked from editing and routed for management
            approval.
          </p>
        )}
        governanceIcon={ShieldCheck}
        governanceTone="accent"
        governanceTitle="Approval Workflow"
        governanceBody={
          vm.needsPhysicalReceipt
            ? "Once approved, warehouse staff must confirm physical goods receipt before Finance can post the AR reversal."
            : "Once approved, Finance can immediately post the Accounts Receivable credit reversal."
        }
      />

      <CreditNoteLifecycleConfirmModal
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
        title="Post Credit Note Reversal"
        titleId="cn-post-reversal-title"
        cancelLabel="Cancel"
        confirmLabel={vm.submitting ? "Posting..." : "Post Reversal"}
        confirmIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
        footerNote="Irreversible · Status POSTED"
        errorTitle="Unable to Post Reversal"
        body={(postTarget) => (
          <p className="text-[13px] leading-relaxed text-muted">
            Posting records the Finance reversal journal and reduces the
            customer&apos;s Accounts Receivable balance against{" "}
            <span className="font-mono text-[12px] font-medium text-ink">
              {postTarget.invoice_number ?? "the source invoice"}
            </span>
            .
          </p>
        )}
        governanceIcon={Landmark}
        governanceTone="warning"
        governanceTitle="Permanent Ledger Entry"
        governanceBody="Finance journal posting cannot be undone. Verify all line amounts and return dispositions before continuing."
      />

      <CreditNoteEditModal
        open={vm.editTarget.open}
        creditNote={vm.editTarget.target}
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

      <CreditNotePrintModal
        open={vm.printTarget.open}
        creditNote={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
        returnFocusRef={actionsTriggerRef}
      />

      <SalesDraftCancelModal
        open={vm.cancelTarget.open}
        summary={buildCreditNoteCancelSummary(vm.cancelTarget.target)}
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
