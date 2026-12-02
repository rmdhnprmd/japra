"use client";

import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { CreditNotePrintModal } from "./CreditNotePrintModal";
import type { useCreditNoteDetail } from "./useCreditNoteDetail";

type CreditNoteDetailState = ReturnType<typeof useCreditNoteDetail>;

export function CreditNoteDetailModals({ vm }: { vm: CreditNoteDetailState }) {
  return (
    <>
      <ErpConfirmModal
        open={vm.submitTarget.open}
        ariaLabel="Submit Credit Note for Approval"
        eyebrow="Credit Note Submission"
        eyebrowTone="accent"
        title="Submit Credit Note for Approval"
        confirmLabel="Submit Credit Note"
        confirmTone="accent"
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConfirmSubmit()}
        onClose={vm.submitTarget.close}
        onExited={vm.submitTarget.clear}
      >
        <p className="text-xs text-muted">
          {vm.submitTarget.target
            ? `Submit ${vm.submitTarget.target.cn_number} (${formatIdr(vm.submitTarget.target.total_amount)}) for management approval?`
            : ""}
        </p>
      </ErpConfirmModal>

      <ErpConfirmModal
        open={vm.postTarget.open}
        ariaLabel="Post Credit Note Reversal"
        eyebrow="Finance Reversal"
        eyebrowTone="accent"
        title="Post Credit Note Reversal"
        confirmLabel="Post Reversal"
        confirmTone="accent"
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConfirmPost()}
        onClose={vm.postTarget.close}
        onExited={vm.postTarget.clear}
      >
        <p className="text-xs text-muted">
          {vm.postTarget.target
            ? `Post ${vm.postTarget.target.cn_number} (${formatIdr(vm.postTarget.target.total_amount)}) to Finance and credit the customer's Accounts Receivable?`
            : ""}
        </p>
      </ErpConfirmModal>

      <CreditNotePrintModal
        open={vm.printTarget.open}
        creditNote={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />
    </>
  );
}
