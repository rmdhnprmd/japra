"use client";

import { Ban, ShieldAlert } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";

export interface SalesDraftCancelSummary {
  id: string;
  documentNumber: string;
  documentLabel: string;
  shortLabel: string;
  partyName: string;
  branchName: string;
  lineCount: number;
  totalAmount: number;
  lockDescription: string;
  targetStatusLabel?: string;
}

interface CancelableSalesBase {
  id: string;
  customer_name?: string | null;
  branch_name?: string | null;
  lines: ReadonlyArray<unknown>;
  total_amount: number;
}

export function buildSalesOrderCancelSummary(
  order: (CancelableSalesBase & { so_number: string }) | null | undefined,
): SalesDraftCancelSummary | null {
  if (!order) return null;
  return {
    id: order.id,
    documentNumber: order.so_number,
    documentLabel: "Sales Order",
    shortLabel: "SO",
    partyName: order.customer_name?.trim() || "Customer",
    branchName: order.branch_name?.trim() || "Branch",
    lineCount: order.lines.length,
    totalAmount: order.total_amount,
    lockDescription: "locked from editing, stock reservation, or submission",
  };
}

export function buildQuotationCancelSummary(
  quotation:
    | (CancelableSalesBase & { quotation_number: string })
    | null
    | undefined,
): SalesDraftCancelSummary | null {
  if (!quotation) return null;
  return {
    id: quotation.id,
    documentNumber: quotation.quotation_number,
    documentLabel: "Sales Quotation",
    shortLabel: "Quotation",
    partyName: quotation.customer_name?.trim() || "Customer",
    branchName: quotation.branch_name?.trim() || "Branch",
    lineCount: quotation.lines.length,
    totalAmount: quotation.total_amount,
    lockDescription: "locked from editing, sending, or conversion",
  };
}

export function buildSalesInvoiceCancelSummary(
  invoice:
    | (CancelableSalesBase & { invoice_number: string })
    | null
    | undefined,
): SalesDraftCancelSummary | null {
  if (!invoice) return null;
  return {
    id: invoice.id,
    documentNumber: invoice.invoice_number,
    documentLabel: "Sales Invoice",
    shortLabel: "Invoice",
    partyName: invoice.customer_name?.trim() || "Customer",
    branchName: invoice.branch_name?.trim() || "Branch",
    lineCount: invoice.lines.length,
    totalAmount: invoice.total_amount,
    targetStatusLabel: "VOIDED",
    lockDescription: "cannot be issued or posted to AR",
  };
}

export function buildCreditNoteCancelSummary(
  creditNote:
    | (CancelableSalesBase & { cn_number: string })
    | null
    | undefined,
): SalesDraftCancelSummary | null {
  if (!creditNote) return null;
  return {
    id: creditNote.id,
    documentNumber: creditNote.cn_number,
    documentLabel: "Credit Note",
    shortLabel: "Credit Note",
    partyName: creditNote.customer_name?.trim() || "Customer",
    branchName: creditNote.branch_name?.trim() || "Branch",
    lineCount: creditNote.lines.length,
    totalAmount: creditNote.total_amount,
    lockDescription:
      "locked from approval submission or AR reversal posting, releasing the creditable invoice balance",
  };
}

interface SalesDraftCancelModalProps {
  open: boolean;
  summary: SalesDraftCancelSummary | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (id: string) => Promise<boolean>;
}

export function SalesDraftCancelModal({
  open,
  summary,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: SalesDraftCancelModalProps) {
  const targetStatus = summary?.targetStatusLabel ?? "CANCELLED";

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(summary)}
      onClose={onClose}
      onExited={onExited}
      title={
        summary
          ? `Cancel Draft ${summary.documentLabel}`
          : "Cancel Draft Document"
      }
      titleId="sales-draft-cancel-modal-title"
      code={summary?.documentNumber}
      codeTitle={summary ? `${summary.documentLabel} number` : undefined}
      subtitle={
        summary ? `${summary.partyName} · ${summary.branchName}` : undefined
      }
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
            <ErpSheetSummaryStrip
              items={[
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
              ]}
            />
          </section>

          <section className="py-5">
            <p className="text-[13px] leading-relaxed text-muted">
              This draft {summary.shortLabel} will be marked{" "}
              <span className="font-mono text-[12px] font-semibold text-danger-ink">
                {targetStatus}
              </span>{" "}
              and {summary.lockDescription}.
            </p>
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
