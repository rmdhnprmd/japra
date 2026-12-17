"use client";

import type { RefObject } from "react";
import { Ban, ShieldAlert } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetReasonField,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpDraftCancelSummary {
  id: string;
  documentNumber: string;
  documentLabel: string;
  shortLabel: string;
  partyName: string;
  branchName?: string | null;
  lineCount: number;
  totalAmount: number;
  lockDescription: string;
  targetStatusLabel?: string;
  extraSummaryItem?: ErpSheetSummaryItem;
}

export interface ErpDraftCancelReasonField {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
}

export interface ErpDraftCancelModalProps {
  open: boolean;
  summary: ErpDraftCancelSummary | null;
  titleId?: string;
  submitting: boolean;
  errorMessage?: string | null;
  reasonField?: ErpDraftCancelReasonField;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onConfirm: (id: string) => Promise<boolean> | void;
}

/**
 * Quiet-luxury confirmation sheet for cancelling or voiding transactional draft
 * documents (Purchase Orders, Sales Orders, Quotations, Invoices, Credit Notes).
 */
export function ErpDraftCancelModal({
  open,
  summary,
  titleId = "erp-draft-cancel-modal-title",
  submitting,
  errorMessage,
  reasonField,
  onClose,
  onExited,
  returnFocusRef,
  onConfirm,
}: ErpDraftCancelModalProps) {
  const targetStatus = summary?.targetStatusLabel ?? "CANCELLED";
  const subtitle = summary
    ? [summary.partyName, summary.branchName].filter(Boolean).join(" · ")
    : undefined;

  const summaryItems: ErpSheetSummaryItem[] = summary
    ? [
        {
          label: "Draft Total",
          value: formatIdr(summary.totalAmount),
          mono: true,
        },
        {
          label: "Line Items",
          value: `${summary.lineCount} ${summary.lineCount === 1 ? "item" : "items"}`,
          mono: true,
          tone: "muted",
        },
        ...(summary.extraSummaryItem ? [summary.extraSummaryItem] : []),
      ]
    : [];

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(summary)}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title={
        summary
          ? `Cancel Draft ${summary.documentLabel}`
          : "Cancel Draft Document"
      }
      titleId={titleId}
      code={summary?.documentNumber}
      codeTitle={summary ? `${summary.documentLabel} number` : undefined}
      subtitle={subtitle}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      cancelLabel="Keep Draft"
      confirmLabel={
        submitting
          ? "Cancelling..."
          : `Cancel Draft ${summary?.shortLabel ?? ""}`.trim()
      }
      confirmIcon={<Ban className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote={summary ? `Irreversible · Status ${targetStatus}` : undefined}
      errorTitle="Unable to Cancel Draft"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (summary) return onConfirm(summary.id);
      }}
    >
      {summary ? (
        <>
          <section className="pb-5">
            <ErpSheetSummaryStrip items={summaryItems} />
          </section>

          <section className={reasonField ? "space-y-4 py-5" : "py-5"}>
            <p className="text-[13px] leading-relaxed text-muted">
              This draft {summary.shortLabel} will be marked{" "}
              <span className="font-mono text-[12px] font-semibold text-danger-ink">
                {targetStatus}
              </span>{" "}
              and {summary.lockDescription}.
            </p>
            {reasonField ? (
              <ErpSheetReasonField
                id={reasonField.id}
                label={reasonField.label}
                value={reasonField.value}
                onChange={reasonField.onChange}
                maxLength={reasonField.maxLength}
                required={reasonField.required}
                disabled={submitting}
                placeholder={reasonField.placeholder}
              />
            ) : null}
          </section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={ShieldAlert}
              tone="warning"
              title="Audit Trail Preserved"
            >
              Cancellation cannot be undone. Its document number stays archived
              in the audit trail and will not be reused.
            </ErpGovernanceNote>
          </section>
        </>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
