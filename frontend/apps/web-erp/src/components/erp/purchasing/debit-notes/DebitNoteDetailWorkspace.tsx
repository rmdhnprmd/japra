"use client";

import {
  CheckCircle2,
  PackageMinus,
  Send,
} from "lucide-react";
import { useRef } from "react";
import { formatPurchasingDocumentSubtitle } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  DebitNoteDetailLinesSection,
  DebitNoteDetailOverviewSection,
} from "./DebitNoteDetailContent";
import { DebitNoteDetailModals } from "./DebitNoteDetailModals";
import { DebitNoteDetailSidebar } from "./DebitNoteDetailSidebar";
import { buildDebitNoteDetailOverflowActions } from "./buildDebitNoteRowActions";
import { resolveDebitNoteBadgeTone } from "./debitNoteUtils";
import { useDebitNoteDetail } from "./useDebitNoteDetail";

export function DebitNoteDetailWorkspace({ dnId }: { dnId: string }) {
  const vm = useDebitNoteDetail(dnId);
  const { debitNote, feedback } = vm;
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const showSubmitPrimary = Boolean(
    debitNote && vm.canCreate && debitNote.status === "DRAFT",
  );
  const showDispatchPrimary = Boolean(
    debitNote && !showSubmitPrimary && vm.canDispatchReturn && vm.readyToDispatch,
  );
  const showPostPrimary = Boolean(
    debitNote &&
      !showSubmitPrimary &&
      !showDispatchPrimary &&
      vm.canPost &&
      vm.readyToPost,
  );

  const overflowActions = debitNote
    ? buildDebitNoteDetailOverflowActions({
        debitNote,
        canCreate: vm.canCreate,
        submitting: vm.submitting,
        downloadingPdf: vm.downloadingPdf,
        onPreviewPrint: () => vm.printTarget.openWith(debitNote),
        onDownloadPdf: () => void vm.handleDownloadPdf(),
        onEditDraft: () => {
          vm.setModalError(null);
          vm.editTarget.openWith(debitNote);
        },
        onCancelDraft: () => {
          vm.setModalError(null);
          vm.cancelTarget.openWith(debitNote);
        },
      })
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/debit-notes"
        backLabel="Back to Debit Notes"
        icon="purchasing"
        title={debitNote ? debitNote.dn_number : "Debit Note Details"}
        statusBadge={
          debitNote ? (
            <ErpStatusBadge tone={resolveDebitNoteBadgeTone(debitNote.status)}>
              {formatEnumLabel(debitNote.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={
          debitNote ? formatPurchasingDocumentSubtitle(debitNote) : undefined
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Debit Note could not be found or is outside your current branch scope."
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          debitNote &&
          (showSubmitPrimary ||
            showDispatchPrimary ||
            showPostPrimary ||
            overflowActions.length > 0) ? (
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
                    vm.submitTarget.openWith(debitNote);
                  }}
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>Submit for Approval</span>
                </ErpButton>
              ) : null}
              {showDispatchPrimary ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.dispatchTarget.openWith(debitNote);
                  }}
                >
                  <PackageMinus className="size-3.5" aria-hidden />
                  <span>Dispatch Return</span>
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
                    vm.postTarget.openWith(debitNote);
                  }}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  <span>Post Adjustment</span>
                </ErpButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for debit note ${debitNote.dn_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                  triggerRef={actionsTriggerRef}
                />
              ) : null}
            </>
          ) : null
        }
        mainCanvas={
          debitNote ? (
            <ErpSplitFormCanvas>
              <DebitNoteDetailOverviewSection debitNote={debitNote} />
              <DebitNoteDetailLinesSection debitNote={debitNote} />
            </ErpSplitFormCanvas>
          ) : null
        }
        topBand={
          debitNote?.trace ? (
            <ErpDocumentTraceWidget trace={debitNote.trace} variant="sheet" />
          ) : null
        }
        dossierRail={
          debitNote ? <DebitNoteDetailSidebar debitNote={debitNote} /> : null
        }
      />

      <DebitNoteDetailModals vm={vm} actionsTriggerRef={actionsTriggerRef} />
    </>
  );
}
