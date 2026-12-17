"use client";

import { Award, Download, Edit3, Printer, Send, XCircle } from "lucide-react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { AwardRfqModal } from "./AwardRfqModal";
import { RecordRfqQuoteModal } from "./RecordRfqQuoteModal";
import { RfqDetailSections } from "./RfqDetailSections";
import { RfqDetailSidebar } from "./RfqDetailSidebar";
import { RfqPrintModal } from "./RfqPrintModal";
import { resolveRfqStatusTone } from "./rfqUtils";
import { useRfqDetail } from "./useRfqDetail";

export function RfqDetailWorkspace({ rfqId }: { rfqId: string }) {
  const vm = useRfqDetail(rfqId);
  const { rfq, feedback, submitting, canMutate } = vm;

  const overflowActions: ErpRowActionItem[] = rfq
    ? [
        { id: "print", label: "Print / PDF", icon: Printer, disabled: submitting, onSelect: () => vm.printTarget.openWith(rfq) },
        { id: "download-pdf", label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF", icon: Download, disabled: submitting || vm.downloadingPdf, onSelect: () => void vm.handleDownloadPdf(rfq) },
        ...(rfq.can_cancel && canMutate
          ? [{ id: "cancel", label: "Cancel RFQ", icon: XCircle, tone: "danger", disabled: submitting, onSelect: () => vm.setCancelConfirmOpen(true) } satisfies ErpRowActionItem]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/rfqs"
        backLabel="Back to RFQs"
        icon="purchasing"
        title={rfq ? rfq.rfq_number : "RFQ Comparison"}
        statusBadge={rfq ? <ErpStatusBadge tone={resolveRfqStatusTone(rfq.status)}>{formatEnumLabel(rfq.status)}</ErpStatusBadge> : undefined}
        subtitle={rfq ? rfq.title : undefined}
        headerActions={
          rfq ? (
            <>
              {rfq.can_open && canMutate ? (
                <ErpButton type="button" variant="primary" size="sm" rounded="lg" disabled={submitting} onClick={() => void vm.handleOpenRfq()} className="gap-1.5">
                  <Send className="size-3.5" aria-hidden />
                  <span>{submitting ? "Opening..." : "Open RFQ"}</span>
                </ErpButton>
              ) : null}
              {rfq.can_record_quote && canMutate ? (
                <ErpButton type="button" variant="secondary" size="sm" rounded="lg" disabled={submitting} onClick={() => vm.openQuoteModal()} className="gap-1.5">
                  <Edit3 className="size-3.5" aria-hidden />
                  <span>Record Quote</span>
                </ErpButton>
              ) : null}
              {rfq.can_award && canMutate ? (
                <ErpButton type="button" variant="primary" size="sm" rounded="lg" disabled={submitting} onClick={() => vm.openAwardModal()} className="gap-1.5">
                  <Award className="size-3.5" aria-hidden />
                  <span>Award & Create PO</span>
                </ErpButton>
              ) : null}
              <ErpRowActionMenu ariaLabel={`Actions for RFQ ${rfq.rfq_number}`} items={overflowActions} />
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
        mainCanvas={
          rfq ? (
            <ErpSplitFormCanvas>
              <RfqDetailSections rfq={rfq} canMutate={canMutate} onRecordQuoteForSupplier={(id) => vm.openQuoteModal(id)} onAwardSupplier={(id) => vm.openAwardModal(id)} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          rfq ? (
            <RfqDetailSidebar rfq={rfq} canMutate={canMutate} onRecordQuoteForSupplier={(id) => vm.openQuoteModal(id)} />
          ) : null
        }
      />

      <RfqPrintModal open={vm.printTarget.open} rfq={vm.printTarget.target} onClose={vm.printTarget.close} onExited={vm.printTarget.clear} />
      <RecordRfqQuoteModal open={vm.quoteModalOpen} rfq={rfq} initialSupplierId={vm.quoteSupplierId} submitting={submitting} errorMessage={vm.modalError} onClose={() => vm.setQuoteModalOpen(false)} onSubmit={vm.handleRecordQuote} />
      <AwardRfqModal open={vm.awardModalOpen} rfq={rfq} initialSupplierId={vm.awardSupplierId} submitting={submitting} errorMessage={vm.modalError} onClose={() => vm.setAwardModalOpen(false)} onSubmit={vm.handleAward} />
      <ErpSheetConfirmModal open={vm.cancelConfirmOpen} onClose={() => vm.setCancelConfirmOpen(false)} titleId="rfq-cancel-confirm-modal-title" code={rfq?.rfq_number} title={`Cancel ${rfq?.rfq_number ?? "RFQ"}?`} confirmLabel="Cancel RFQ" confirmVariant="danger" submitting={submitting} errorMessage={vm.modalError} onConfirm={() => void vm.handleConfirmCancel()}>
        <p className="text-xs leading-relaxed text-muted">Cancelling this RFQ stops quote collection and prevents awarding a Purchase Order.</p>
      </ErpSheetConfirmModal>
    </>
  );
}
