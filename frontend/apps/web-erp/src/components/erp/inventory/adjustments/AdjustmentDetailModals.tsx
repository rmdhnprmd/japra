"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import { Send, ShieldCheck } from "lucide-react";
import type { RefObject } from "react";
import {
  ErpDraftCancelModal,
  type ErpDraftCancelSummary,
} from "@/components/erp/shared/documents/ErpDraftCancelModal";
import { ErpLifecycleConfirmModal } from "@/components/erp/shared/documents/ErpLifecycleConfirmModal";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import { AdjustmentPrintModal } from "./AdjustmentPrintModal";
import { resolveReasonMeta, type AdjustmentDetailSummary } from "./adjustmentUtils";

interface AdjustmentDetailModalsProps {
  adjustment: StockAdjustmentDto | null;
  summary: AdjustmentDetailSummary | null;
  submitting: boolean;
  submitModalOpen: boolean;
  onCloseSubmitModal: () => void;
  onConfirmSubmit: () => Promise<boolean>;
  cancelModalOpen: boolean;
  onCloseCancelModal: () => void;
  onConfirmCancel: () => Promise<boolean>;
  printOpen: boolean;
  printTarget: StockAdjustmentDto | null;
  onClosePrint: () => void;
  onExitedPrint: () => void;
  printReturnFocusRef: RefObject<HTMLElement | null>;
}

/**
 * Coordinates lifecycle confirmation dialogs (Submit Approval, Cancel Draft)
 * and the PDF voucher print modal for the Stock Adjustment detail workspace.
 */
export function AdjustmentDetailModals({
  adjustment,
  summary,
  submitting,
  submitModalOpen,
  onCloseSubmitModal,
  onConfirmSubmit,
  cancelModalOpen,
  onCloseCancelModal,
  onConfirmCancel,
  printOpen,
  printTarget,
  onClosePrint,
  onExitedPrint,
  printReturnFocusRef,
}: AdjustmentDetailModalsProps) {
  const reasonMeta = adjustment ? resolveReasonMeta(adjustment.reason_code) : null;

  const cancelSummary: ErpDraftCancelSummary | null =
    adjustment && reasonMeta
      ? {
          id: adjustment.id,
          documentNumber: adjustment.adjustment_number,
          documentLabel: "Stock Adjustment",
          shortLabel: "adjustment",
          partyName: reasonMeta.label,
          branchName: adjustment.branch_name,
          lineCount: adjustment.lines.length,
          totalAmount: adjustment.total_value_impact,
          lockDescription:
            "permanently locked from editing or approval submission, with zero stock or General Ledger impact",
        }
      : null;

  return (
    <>
      <ErpLifecycleConfirmModal<StockAdjustmentDto>
        open={submitModalOpen}
        target={adjustment}
        onClose={onCloseSubmitModal}
        onConfirm={() => void onConfirmSubmit()}
        submitting={submitting}
        title="Submit Stock Adjustment"
        titleId="adjustment-submit-confirm-title"
        code={adjustment?.adjustment_number}
        codeTitle="Stock Adjustment document number"
        subtitle={
          adjustment && reasonMeta
            ? `${adjustment.branch_name ?? "Active Branch"} · ${reasonMeta.label}`
            : undefined
        }
        summaryItems={(adj) => [
          {
            label: "SKUs Adjusted",
            value: formatGroupedNumber(summary?.lineCount ?? adj.lines.length),
            mono: true,
          },
          {
            label: "Reason",
            value: resolveReasonMeta(adj.reason_code).label,
          },
          {
            label: "Value Impact",
            value: formatIdr(adj.total_value_impact),
            mono: true,
            tone: adj.total_value_impact < 0 ? "danger" : "default",
          },
        ]}
        cancelLabel="Keep Draft"
        confirmLabel={submitting ? "Submitting..." : "Submit to Approval Inbox"}
        confirmIcon={<Send className="size-3.5" aria-hidden />}
        footerNote="Locks further draft edits"
        errorTitle="Unable to Submit Adjustment"
        body={() => (
          <p className="text-[13px] leading-relaxed text-muted">
            Once submitted, line quantities and cost valuations are locked and routed
            to Approval Inbox. Inventory stock and General Ledger entries post only
            after approval.
          </p>
        )}
        governanceIcon={ShieldCheck}
        governanceTone="accent"
        governanceTitle="GL Posting Preview"
        governanceBody={reasonMeta?.glHint ?? "STOCK_ADJ ledger entry on approval"}
      />

      <ErpDraftCancelModal
        open={cancelModalOpen}
        summary={cancelSummary}
        titleId="adjustment-cancel-confirm-title"
        submitting={submitting}
        onClose={onCloseCancelModal}
        onConfirm={() => onConfirmCancel()}
      />

      <AdjustmentPrintModal
        open={printOpen}
        adjustment={printTarget}
        onClose={onClosePrint}
        onExited={onExitedPrint}
        returnFocusRef={printReturnFocusRef}
      />
    </>
  );
}
