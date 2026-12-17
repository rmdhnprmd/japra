"use client";

import { Ban, Copy, Download, Printer, Send } from "lucide-react";
import { useRef } from "react";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { copyTextWithToast } from "@/components/erp/shared/utils/copyTextWithToast";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { OpnameCancelConfirmModal } from "./OpnameCancelConfirmModal";
import { OpnameDetailLinesSection } from "./OpnameDetailLinesSection";
import { OpnameDetailOverviewSection } from "./OpnameDetailOverviewSection";
import { OpnameDetailSidebar } from "./OpnameDetailSidebar";
import { OpnameLineEntrySection } from "./OpnameLineEntrySection";
import { OpnamePrintModal } from "./OpnamePrintModal";
import { OpnameSubmitConfirmModal } from "./OpnameSubmitConfirmModal";
import { resolveOpnameStatusTone } from "./opnameUtils";
import { useOpnameDetail } from "./useOpnameDetail";

interface OpnameDetailWorkspaceProps {
  opnameId: string;
}

/**
 * Quiet Luxury Stock Opname detail workspace built on ErpSplitDetailShell.
 */
export function OpnameDetailWorkspace({
  opnameId,
}: OpnameDetailWorkspaceProps) {
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const vm = useOpnameDetail(opnameId);
  const { opname, summary, feedback } = vm;

  const subtitle = opname
    ? `${opname.branch_name ?? "Branch"} · Started ${formatDateTimeId(
        opname.started_at,
        "—",
        vm.tenantTimezone,
      )} · By ${opname.created_by_name ?? "Staff"}`
    : undefined;

  const overflowActions: ErpRowActionItem[] = opname
    ? [
        {
          id: "download-pdf",
          label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
          icon: Download,
          disabled: vm.submitting || vm.downloadingPdf,
          onSelect: () => void vm.handleDownloadPdf(opname),
        },
        {
          id: "copy-opname-number",
          label: "Copy Opname Number",
          icon: Copy,
          onSelect: () =>
            void copyTextWithToast(opname.opname_number, "Opname number"),
        },
        ...(vm.canCancel
          ? [
              {
                id: "cancel-opname",
                label: "Cancel Opname",
                icon: Ban,
                tone: "danger" as const,
                disabled: vm.submitting,
                onSelect: () => vm.setCancelModalOpen(true),
              },
            ]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/inventory/opnames"
        backLabel="Back to Stock Opnames"
        icon="inventory"
        title={opname ? opname.opname_number : "Stock Opname Details"}
        statusBadge={
          opname ? (
            <ErpStatusBadge
              tone={resolveOpnameStatusTone(opname.status)}
              mono={false}
            >
              {formatEnumLabel(opname.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          opname ? (
            <>
              <ErpButton
                type="button"
                variant={vm.canRecord ? "secondary" : "primary"}
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => vm.printTarget.openWith(opname)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print / PDF</span>
              </ErpButton>
              {vm.canRecord ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting || !vm.canSubmit}
                  onClick={() => vm.setSubmitModalOpen(true)}
                  className="gap-1.5"
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>Submit for Approval</span>
                </ErpButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for opname ${opname.opname_number}`}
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
        notFoundMessage="The requested Stock Opname session could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        topBand={
          opname?.trace ? (
            <ErpDocumentTraceWidget trace={opname.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          opname && summary ? (
            <ErpSplitFormCanvas>
              <OpnameDetailOverviewSection
                opname={opname}
                tenantTimezone={vm.tenantTimezone}
              />

              {vm.canRecord ? (
                <OpnameLineEntrySection
                  opnameId={opname.id}
                  opnameNumber={opname.opname_number}
                  branchId={opname.branch_id}
                  products={vm.products}
                  countedProductIds={vm.countedProductIds}
                  selectedProductId={vm.selectedProductId}
                  countedQty={vm.countedQty}
                  lineNotes={vm.lineNotes}
                  submitting={vm.submitting}
                  qtyInputRef={vm.qtyInputRef}
                  onSelectProduct={vm.handleSelectProduct}
                  onCountedQtyChange={vm.setCountedQty}
                  onLineNotesChange={vm.setLineNotes}
                  onSubmitCount={vm.handleSubmitCount}
                />
              ) : null}

              <OpnameDetailLinesSection
                opname={opname}
                summary={summary}
                canRecord={vm.canRecord}
                submitting={vm.submitting}
                tenantTimezone={vm.tenantTimezone}
                onRecountLine={vm.handleRecountLine}
              />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          opname && summary ? (
            <OpnameDetailSidebar opname={opname} summary={summary} />
          ) : null
        }
      />

      <OpnameSubmitConfirmModal
        open={vm.submitModalOpen}
        opname={opname}
        submitting={vm.submitting}
        onClose={() => vm.setSubmitModalOpen(false)}
        onConfirm={vm.handleConfirmSubmit}
      />

      <OpnameCancelConfirmModal
        open={vm.cancelModalOpen}
        opname={opname}
        submitting={vm.submitting}
        onClose={() => vm.setCancelModalOpen(false)}
        onConfirm={vm.handleConfirmCancel}
      />

      <OpnamePrintModal
        open={vm.printTarget.open}
        opname={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />
    </>
  );
}
