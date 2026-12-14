"use client";

import { Ban, CheckCircle2, Download, Pencil, Printer, Send } from "lucide-react";
import { useRef } from "react";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  CreditNoteDetailLinesSection,
  CreditNoteDetailOverviewSection,
  CreditNoteDetailSidebar,
} from "./CreditNoteDetailContent";
import { CreditNoteDetailModals } from "./CreditNoteDetailModals";
import {
  resolveCreditNoteBadgeTone,
  resolveCreditNotePrintLabel,
} from "./creditNoteUtils";
import { useCreditNoteDetail } from "./useCreditNoteDetail";

export function CreditNoteDetailWorkspace({ cnId }: { cnId: string }) {
  const vm = useCreditNoteDetail(cnId);
  const { creditNote, feedback } = vm;
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const showSubmitPrimary = Boolean(
    creditNote && vm.canSubmit && creditNote.status === "DRAFT",
  );
  const showPostPrimary = Boolean(
    creditNote && !showSubmitPrimary && vm.canPost && vm.isReadyToPost,
  );

  const overflowActions: ErpRowActionItem[] = [];
  if (creditNote) {
    overflowActions.push(
      {
        id: "print",
        label: resolveCreditNotePrintLabel(creditNote.status),
        icon: Printer,
        disabled: vm.submitting,
        onSelect: () => vm.printTarget.openWith(creditNote),
      },
      {
        id: "download",
        label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: vm.submitting || vm.downloadingPdf,
        onSelect: () => void vm.handleDownloadPdf(),
      },
    );
    if (vm.canSubmit && creditNote.status === "DRAFT") {
      overflowActions.push(
        {
          id: "edit",
          label: "Edit Draft",
          icon: Pencil,
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.editTarget.openWith(creditNote);
          },
        },
        {
          id: "cancel",
          label: "Cancel Draft",
          icon: Ban,
          tone: "danger",
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.cancelTarget.openWith(creditNote);
          },
        },
      );
    }
  }

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/credit-notes"
        backLabel="Back to Credit Notes"
        icon="sales"
        title={creditNote ? creditNote.cn_number : "Credit Note Details"}
        statusBadge={
          creditNote ? (
            <ErpStatusBadge tone={resolveCreditNoteBadgeTone(creditNote.status)}>
              {formatEnumLabel(creditNote.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={creditNote ? formatSalesDocumentSubtitle(creditNote) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Credit Note could not be found or is outside your current branch scope."
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          creditNote &&
          (showSubmitPrimary || showPostPrimary || overflowActions.length > 0) ? (
            <>
              {showSubmitPrimary ? (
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
              {showPostPrimary ? (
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
                  triggerRef={actionsTriggerRef}
                />
              ) : null}
            </>
          ) : null
        }
        topBand={
          creditNote?.trace ? (
            <ErpDocumentTraceWidget trace={creditNote.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          creditNote ? (
            <ErpSplitFormCanvas>
              <CreditNoteDetailOverviewSection
                creditNote={creditNote}
                needsPhysicalReceipt={vm.needsPhysicalReceipt}
              />
              <CreditNoteDetailLinesSection creditNote={creditNote} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          creditNote ? (
            <CreditNoteDetailSidebar
              creditNote={creditNote}
              needsPhysicalReceipt={vm.needsPhysicalReceipt}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      />

      <CreditNoteDetailModals vm={vm} actionsTriggerRef={actionsTriggerRef} />
    </>
  );
}
