"use client";

import { Ban, Copy, Download, FileCheck2, Printer, Send } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { AdjustmentDetailLinesSection } from "./AdjustmentDetailLinesSection";
import { AdjustmentDetailModals } from "./AdjustmentDetailModals";
import { AdjustmentDetailOverviewSection } from "./AdjustmentDetailOverviewSection";
import { AdjustmentDetailSidebar } from "./AdjustmentDetailSidebar";
import { resolveAdjustmentStatusTone, resolveReasonMeta } from "./adjustmentUtils";
import { useAdjustmentDetail } from "./useAdjustmentDetail";

interface AdjustmentDetailWorkspaceProps {
  adjustmentId: string;
}

/**
 * Quiet Luxury Stock Adjustment detail workspace built on ErpSplitDetailShell.
 */
export function AdjustmentDetailWorkspace({
  adjustmentId,
}: AdjustmentDetailWorkspaceProps) {
  const router = useRouter();
  const printTriggerRef = useRef<HTMLButtonElement | null>(null);
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const vm = useAdjustmentDetail(adjustmentId);
  const { adjustment, summary, feedback } = vm;
  const isDraft = Boolean(vm.canMutate && adjustment?.status === "DRAFT");

  const subtitle = adjustment
    ? `${adjustment.branch_name ?? "Branch"} · ${resolveReasonMeta(adjustment.reason_code).label} · ${formatDateId(adjustment.adjustment_date, "—")}`
    : undefined;

  const overflowActions: ErpRowActionItem[] = adjustment
    ? [
        {
          id: "download-pdf",
          label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
          icon: Download,
          disabled: vm.submitting || vm.downloadingPdf,
          onSelect: () => void vm.handleDownloadPdf(adjustment),
        },
        {
          id: "copy-number",
          label: "Copy Adjustment Number",
          icon: Copy,
          onSelect: () =>
            void copyTextWithToast(
              adjustment.adjustment_number,
              "Adjustment number",
            ),
        },
        ...(adjustment.approval_item_id
          ? [
              {
                id: "open-approval-item",
                label: "Open Approval Item",
                icon: FileCheck2,
                onSelect: () =>
                  router.push(`/approvals/${adjustment.approval_item_id}`),
              },
            ]
          : []),
        ...(vm.canCancel
          ? [
              {
                id: "cancel-draft",
                label: "Cancel Draft",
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
        backHref="/inventory/adjustments"
        backLabel="Back to Stock Adjustments"
        icon="inventory"
        title={
          adjustment ? adjustment.adjustment_number : "Stock Adjustment Details"
        }
        statusBadge={
          adjustment ? (
            <ErpStatusBadge
              tone={resolveAdjustmentStatusTone(adjustment.status)}
              mono={false}
            >
              {formatEnumLabel(adjustment.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={subtitle}
        headerActions={
          adjustment ? (
            <>
              <ErpButton
                ref={printTriggerRef}
                type="button"
                variant={isDraft ? "secondary" : "primary"}
                size="sm"
                rounded="lg"
                disabled={vm.submitting}
                onClick={() => vm.printTarget.openWith(adjustment)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print Voucher</span>
              </ErpButton>
              {isDraft ? (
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
                  ariaLabel={`Actions for stock adjustment ${adjustment.adjustment_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                  triggerRef={actionsTriggerRef}
                />
              ) : null}
            </>
          ) : null
        }
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Stock Adjustment could not be found or is outside your current branch scope."
        topBand={
          adjustment?.trace ? (
            <ErpDocumentTraceWidget trace={adjustment.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          adjustment && summary ? (
            <ErpSplitFormCanvas>
              <AdjustmentDetailOverviewSection
                adjustment={adjustment}
                tenantTimezone={vm.tenantTimezone}
              />
              <AdjustmentDetailLinesSection
                adjustment={adjustment}
                summary={summary}
              />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          adjustment && summary ? (
            <AdjustmentDetailSidebar
              adjustment={adjustment}
              summary={summary}
            />
          ) : null
        }
      />

      <AdjustmentDetailModals
        adjustment={adjustment}
        summary={summary}
        submitting={vm.submitting}
        submitModalOpen={vm.submitModalOpen}
        onCloseSubmitModal={() => vm.setSubmitModalOpen(false)}
        onConfirmSubmit={vm.handleConfirmSubmit}
        cancelModalOpen={vm.cancelModalOpen}
        onCloseCancelModal={() => vm.setCancelModalOpen(false)}
        onConfirmCancel={vm.handleConfirmCancel}
        printOpen={vm.printTarget.open}
        printTarget={vm.printTarget.target}
        onClosePrint={vm.printTarget.close}
        onExitedPrint={vm.printTarget.clear}
        printReturnFocusRef={printTriggerRef}
      />
    </>
  );
}
