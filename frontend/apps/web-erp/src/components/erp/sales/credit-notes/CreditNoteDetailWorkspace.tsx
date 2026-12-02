"use client";

import { CheckCircle2, Printer, Send } from "lucide-react";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildCreditNoteMetaItems,
  CreditNoteDetailLinesCard,
  CreditNoteDetailSidebar,
} from "./CreditNoteDetailContent";
import { CreditNoteDetailModals } from "./CreditNoteDetailModals";
import { useCreditNoteDetail } from "./useCreditNoteDetail";

export function CreditNoteDetailWorkspace({ cnId }: { cnId: string }) {
  const vm = useCreditNoteDetail(cnId);
  const { creditNote, feedback } = vm;

  const overflowActions: ErpRowActionItem[] = creditNote
    ? [
        {
          id: "print",
          label: "Print / PDF",
          icon: Printer,
          disabled: vm.submitting,
          onSelect: () => vm.printTarget.openWith(creditNote),
        },
      ]
    : [];

  return (
    <>
      <ErpDocumentDetailShell
        backHref="/sales/credit-notes"
        backLabel="Back to Credit Notes"
        icon="sales"
        title={creditNote ? creditNote.cn_number : "Credit Note Details"}
        statusBadge={
          creditNote ? (
            <ErpStatusBadge tone={creditNote.status === "REJECTED" ? "danger" : "neutral"}>
              {formatEnumLabel(creditNote.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={
          creditNote
            ? `${creditNote.customer_name ?? "Customer"}${creditNote.branch_name ? ` · ${creditNote.branch_name}` : ""}`
            : undefined
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notice={feedback.notice}
        errorMessage={feedback.errorMessage}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          creditNote ? (
            <>
              {vm.canSubmit && creditNote.status === "DRAFT" ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.submitTarget.openWith(creditNote);
                  }}
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>Submit for Approval</span>
                </ErpButton>
              ) : null}
              {vm.canPost && vm.isReadyToPost ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.postTarget.openWith(creditNote);
                  }}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  <span>Post Reversal</span>
                </ErpButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for credit note ${creditNote.cn_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                />
              ) : null}
            </>
          ) : null
        }
        traceSlot={creditNote?.trace ? <ErpDocumentTraceWidget trace={creditNote.trace} /> : null}
        metadataItems={buildCreditNoteMetaItems(creditNote, vm.needsPhysicalReceipt)}
        sidebar={
          creditNote ? (
            <CreditNoteDetailSidebar
              creditNote={creditNote}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      >
        {creditNote ? <CreditNoteDetailLinesCard creditNote={creditNote} /> : null}
      </ErpDocumentDetailShell>

      <CreditNoteDetailModals vm={vm} />
    </>
  );
}
