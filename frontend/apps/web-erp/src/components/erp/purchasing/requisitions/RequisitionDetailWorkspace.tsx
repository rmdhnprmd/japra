"use client";

import { ArrowRightLeft, Download, FileSpreadsheet, Pencil, Printer, Send, XCircle } from "lucide-react";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { ConvertRequisitionToPoModal } from "./ConvertRequisitionToPoModal";
import { RequisitionDetailSections } from "./RequisitionDetailSections";
import { RequisitionDetailSidebar } from "./RequisitionDetailSidebar";
import { RequisitionEditModal } from "./RequisitionEditModal";
import { RequisitionPrintModal } from "./RequisitionPrintModal";
import { resolvePrPriorityTone, resolvePrStatusTone } from "./prUtils";
import { useRequisitionDetail } from "./useRequisitionDetail";

export function RequisitionDetailWorkspace({ prId }: { prId: string }) {
  const vm = useRequisitionDetail(prId);
  const { requisition: pr, feedback, submitting, canMutate } = vm;

  const overflowActions: ErpRowActionItem[] = pr
    ? [
        { id: "print", label: "Print / PDF", icon: Printer, disabled: submitting, onSelect: () => vm.printTarget.openWith(pr) },
        { id: "download-pdf", label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF", icon: Download, disabled: submitting || vm.downloadingPdf, onSelect: () => void vm.handleDownloadPdf(pr) },
        ...(pr.can_edit && canMutate
          ? [{ id: "edit", label: "Edit Draft", icon: Pencil, disabled: submitting, onSelect: () => void vm.handleOpenEdit(pr) } satisfies ErpRowActionItem]
          : []),
        ...(pr.can_cancel && canMutate
          ? [{ id: "cancel", label: "Cancel Draft", icon: XCircle, tone: "danger", disabled: submitting, onSelect: () => vm.setCancelConfirmOpen(true) } satisfies ErpRowActionItem]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/requisitions"
        backLabel="Back to Requisitions"
        icon="purchasing"
        title={pr ? pr.pr_number : "Purchase Requisition"}
        statusBadge={
          pr ? (
            <>
              <ErpStatusBadge tone={resolvePrStatusTone(pr.status)}>{formatEnumLabel(pr.status)}</ErpStatusBadge>
              <ErpStatusBadge tone={resolvePrPriorityTone(pr.priority)}>{formatEnumLabel(pr.priority)}</ErpStatusBadge>
            </>
          ) : undefined
        }
        subtitle={pr ? [pr.department_or_cost_center || "General", pr.branch_name].filter(Boolean).join(" · ") : undefined}
        headerActions={
          pr ? (
            <>
              {pr.can_submit && canMutate ? (
                <ErpButton type="button" variant="primary" size="sm" rounded="lg" disabled={submitting} onClick={() => void vm.handleSubmitForApproval()} className="gap-1.5">
                  <Send className="size-3.5" aria-hidden />
                  <span>{submitting ? "Submitting..." : "Submit for Approval"}</span>
                </ErpButton>
              ) : null}
              {pr.status === "APPROVED" && canMutate ? (
                <>
                  <ErpLinkButton href={`/purchasing/rfqs/create?pr_id=${pr.id}`} variant="secondary" size="sm" rounded="lg" className="gap-1.5">
                    <FileSpreadsheet className="size-3.5" aria-hidden />
                    <span>Create RFQ</span>
                  </ErpLinkButton>
                  <ErpButton type="button" variant="primary" size="sm" rounded="lg" disabled={submitting} onClick={() => void vm.handleOpenConvert()} className="gap-1.5">
                    <ArrowRightLeft className="size-3.5" aria-hidden />
                    <span>Convert to PO</span>
                  </ErpButton>
                </>
              ) : null}
              <ErpRowActionMenu ariaLabel={`Actions for PR ${pr.pr_number}`} items={overflowActions} />
            </>
          ) : null
        }
        loading={vm.loading}
        notFound={vm.notFound}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        topBand={pr?.trace ? <ErpDocumentTraceWidget trace={pr.trace} variant="sheet" /> : null}
        mainCanvas={pr ? <ErpSplitFormCanvas><RequisitionDetailSections requisition={pr} /></ErpSplitFormCanvas> : null}
        dossierRail={pr ? <RequisitionDetailSidebar requisition={pr} /> : null}
      />

      <RequisitionPrintModal open={vm.printTarget.open} requisition={vm.printTarget.target} onClose={vm.printTarget.close} onExited={vm.printTarget.clear} />
      <RequisitionEditModal open={vm.editTarget.open} requisition={vm.editTarget.target} products={vm.products} suppliers={vm.suppliers} submitting={submitting} errorMessage={vm.modalError} onClose={vm.editTarget.close} onExited={vm.editTarget.clear} onSave={vm.handleUpdateDraft} />
      <ConvertRequisitionToPoModal open={vm.convertOpen} requisition={pr} suppliers={vm.suppliers} submitting={submitting} errorMessage={vm.modalError} onClose={() => vm.setConvertOpen(false)} onSubmit={vm.handleConvertToPo} />
      <ErpSheetConfirmModal open={vm.cancelConfirmOpen} onClose={() => vm.setCancelConfirmOpen(false)} titleId="pr-cancel-confirm-modal-title" code={pr?.pr_number} title={`Cancel ${pr?.pr_number ?? "Requisition"}?`} confirmLabel="Cancel Draft PR" confirmVariant="danger" submitting={submitting} errorMessage={vm.modalError} onConfirm={() => void vm.handleConfirmCancel()}>
        <p className="text-xs leading-relaxed text-muted">Cancelling a draft Purchase Requisition locks it permanently and prevents approval submission.</p>
      </ErpSheetConfirmModal>
    </>
  );
}
