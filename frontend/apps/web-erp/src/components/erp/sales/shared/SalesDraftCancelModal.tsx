"use client";

import type { RefObject } from "react";
import {
  ErpDraftCancelModal,
  type ErpDraftCancelSummary,
} from "@/components/erp/shared/documents/ErpDraftCancelModal";

export type SalesDraftCancelSummary = ErpDraftCancelSummary;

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
  returnFocusRef?: RefObject<HTMLElement | null>;
  onConfirm: (id: string) => Promise<boolean>;
}

export function SalesDraftCancelModal({
  open,
  summary,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onConfirm,
}: SalesDraftCancelModalProps) {
  return (
    <ErpDraftCancelModal
      open={open}
      summary={summary}
      titleId="sales-draft-cancel-modal-title"
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      onConfirm={onConfirm}
    />
  );
}
