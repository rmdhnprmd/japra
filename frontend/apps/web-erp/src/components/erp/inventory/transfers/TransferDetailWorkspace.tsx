"use client";

import { Copy, Download, PackageCheck, Printer, Send, X } from "lucide-react";
import { useRef } from "react";
import { copyTextWithToast } from "@/components/erp/shared/utils/copyTextWithToast";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { TransferDetailLinesSection } from "./TransferDetailLinesSection";
import { TransferDetailOverviewSection } from "./TransferDetailOverviewSection";
import { TransferDetailSidebar } from "./TransferDetailSidebar";
import { TransferPrintModal } from "./TransferPrintModal";
import { TransferReceiveForm } from "./TransferReceiveForm";
import { resolveTransferStatusTone } from "./transferUtils";
import { useTransferDetail } from "./useTransferDetail";

interface TransferDetailWorkspaceProps {
  transferId: string;
}

/**
 * Quiet Luxury Branch Transfer detail workspace built on ErpSplitDetailShell.
 */
export function TransferDetailWorkspace({
  transferId,
}: TransferDetailWorkspaceProps) {
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const vm = useTransferDetail(transferId);
  const { transfer, summary, feedback } = vm;

  const subtitle = transfer
    ? `${transfer.origin_branch_name ?? "Origin"} → ${transfer.destination_branch_name ?? "Destination"} · ${formatEnumLabel(transfer.transfer_scope)}`
    : undefined;

  const overflowActions: ErpRowActionItem[] = transfer
    ? [
        {
          id: "download-pdf",
          label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
          icon: Download,
          disabled: vm.submitting || vm.downloadingPdf,
          onSelect: () => void vm.handleDownloadPdf(transfer),
        },
        {
          id: "copy-transfer-number",
          label: "Copy Transfer Number",
          icon: Copy,
          onSelect: () =>
            void copyTextWithToast(transfer.transfer_number, "Transfer number"),
        },
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/inventory/transfers"
        backLabel="Back to Branch Transfers"
        icon="inventory"
        title={transfer ? transfer.transfer_number : "Transfer Details"}
        statusBadge={
          transfer ? (
            <ErpStatusBadge tone={resolveTransferStatusTone(transfer.status)} mono={false}>
              {formatEnumLabel(transfer.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          transfer ? (
            <>
              <ErpButton
                type="button"
                variant={vm.canDispatch || vm.canReceive ? "secondary" : "primary"}
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => vm.printTarget.openWith(transfer)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print / PDF</span>
              </ErpButton>
            {vm.canDispatch ? (
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => void vm.handleDispatch()}
                className="gap-1.5"
              >
                <Send className="size-3.5" aria-hidden />
                <span>Dispatch Transfer</span>
              </ErpButton>
            ) : null}
            {vm.canReceive ? (
              <ErpButton
                type="button"
                variant={vm.showReceiveForm ? "secondary" : "primary"}
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => vm.setShowReceiveForm((prev) => !prev)}
                className="gap-1.5"
              >
                {vm.showReceiveForm ? (
                  <X className="size-3.5" aria-hidden />
                ) : (
                  <PackageCheck className="size-3.5" aria-hidden />
                )}
                <span>
                  {vm.showReceiveForm ? "Cancel Receive" : "Receive Transfer"}
                </span>
              </ErpButton>
            ) : null}
            {overflowActions.length > 0 ? (
              <ErpRowActionMenu
                ariaLabel={`Actions for transfer ${transfer.transfer_number}`}
                items={overflowActions}
                disabled={vm.submitting}
                triggerRef={actionsTriggerRef}
              />
            ) : null}
          </>
        ) : null
      }
      loading={vm.loading}
      notFound={vm.notFound}
      notFoundMessage="The requested Branch Transfer could not be found or is outside your current branch scope."
      errorMessage={feedback.errorMessage}
      onDismissError={() => feedback.setErrorMessage(null)}
      notice={feedback.notice}
      onDismissNotice={() => feedback.setNotice(null)}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => void vm.reload()}
      topBand={
        transfer?.trace ? (
          <ErpDocumentTraceWidget trace={transfer.trace} variant="sheet" />
        ) : null
      }
      mainCanvas={
        transfer && summary ? (
          <ErpSplitFormCanvas>
            <TransferDetailOverviewSection
              transfer={transfer}
              summary={summary}
              tenantTimezone={vm.tenantTimezone}
            />

            {vm.canReceive && vm.showReceiveForm ? (
              <ErpSplitFormSection
                title="Destination Receipt"
                description="Verify received quantities and record shortage or over-receive resolutions before posting."
              >
                <TransferReceiveForm
                  transfer={transfer}
                  submitting={vm.submitting}
                  onReceive={vm.handleReceive}
                  onDone={() => vm.setShowReceiveForm(false)}
                  onCancel={() => vm.setShowReceiveForm(false)}
                />
              </ErpSplitFormSection>
            ) : null}

            <TransferDetailLinesSection transfer={transfer} summary={summary} />
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={
        transfer && summary ? (
          <TransferDetailSidebar transfer={transfer} summary={summary} />
        ) : null
      }
    />
      <TransferPrintModal
        open={vm.printTarget.open}
        transfer={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />
    </>
  );
}
