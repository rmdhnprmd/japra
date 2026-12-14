"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { ErpDocumentTableListRow } from "@/components/erp/shared/documents/ErpDocumentTableList";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesDocumentPartyFields,
  computeSalesCardAmounts,
  formatSalesBreakdownLabel,
  summarizeSalesLines,
} from "../shared/salesDocumentUtils";
import { formatSalesCustomerCardTitle } from "../shared/SalesCustomerPartyMeta";
import { buildSalesInvoiceRowActions } from "./buildSalesInvoiceRowActions";
import {
  isSalesInvoiceOverdue,
  resolveSalesInvoiceBadgeTone,
  resolveSalesInvoiceDisplayStatus,
} from "./salesInvoiceUtils";
import { SalesInvoiceVerifyForm } from "./SalesInvoiceVerifyForm";

interface BuildSalesInvoiceListRowsInput {
  invoices: SalesInvoiceDto[];
  accounts: CashBankAccountDto[];
  tenantTimezone: string | null;
  currentUserId: string | undefined;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  canCreateCreditNote: boolean;
  canRequestFallback: boolean;
  submitting: boolean;
  downloadingInvoiceId: string | null;
  verifyInvoiceId: string | null;
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  paymentProofFile?: File | null;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onIssueInvoice: (inv: SalesInvoiceDto) => void;
  onCancelDraft: (inv: SalesInvoiceDto) => void;
  onToggleVerify: (inv: SalesInvoiceDto) => void;
  onRequestFallback: (inv: SalesInvoiceDto) => void;
  onCreateCreditNote: (inv: SalesInvoiceDto) => void;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange?: (file: File | null) => void;
  onConfirmVerify: (invoiceId: string, allowOverpayment?: boolean) => void;
}

export function buildSalesInvoiceListRows({
  invoices,
  accounts,
  tenantTimezone,
  currentUserId,
  canCreateInvoice,
  canVerifyAr,
  canCreateCreditNote,
  canRequestFallback,
  submitting,
  downloadingInvoiceId,
  verifyInvoiceId,
  cashBankAccountId,
  payAmount,
  transferRef,
  paymentProofFile = null,
  onPreviewPrint,
  onDownloadPdf,
  onIssueInvoice,
  onCancelDraft,
  onToggleVerify,
  onRequestFallback,
  onCreateCreditNote,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onPaymentProofChange,
  onConfirmVerify,
}: BuildSalesInvoiceListRowsInput): ErpDocumentTableListRow[] {
  return invoices.map((inv) => {
    const isOpen = ["ISSUED", "PARTIALLY_PAID"].includes(inv.status);
    const isSelfMaker = inv.created_by === currentUserId;
    const overdue = isSalesInvoiceOverdue(inv, tenantTimezone);
    const displayStatus = resolveSalesInvoiceDisplayStatus(inv, tenantTimezone);
    const subtotal = inv.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
    const { taxAmount } = computeSalesCardAmounts(inv.total_amount, subtotal);
    const { itemLabel, totalQty } = summarizeSalesLines(inv.lines, (line) => line.qty);

    return {
      id: inv.id,
      detailHref: `/sales/invoices/${inv.id}`,
      documentNumber: inv.invoice_number,
      documentSubtext: inv.so_number ? (
        <span className="whitespace-nowrap">{`SO: ${inv.so_number}`}</span>
      ) : undefined,
      documentSubtextMono: true,
      middleCell: (
        <span className="whitespace-nowrap font-mono text-muted">
          {inv.due_date ?? "—"}
        </span>
      ),
      ...buildSalesDocumentPartyFields(inv),
      totalAmount: formatIdr(inv.total_amount),
      totalSubtext:
        inv.remaining_balance > 0 ? (
          <p
            className={
              overdue
                ? "mt-0.5 whitespace-nowrap text-[10.5px] text-warning"
                : "mt-0.5 whitespace-nowrap text-[10.5px] text-muted"
            }
          >
            Open: {formatIdr(inv.remaining_balance)}
          </p>
        ) : null,
      statusLabel: formatEnumLabel(displayStatus),
      statusTone: resolveSalesInvoiceBadgeTone(displayStatus),
      actions: buildSalesInvoiceRowActions({
        invoice: inv,
        isOpen,
        canCreateInvoice,
        canVerifyAr,
        canCreateCreditNote,
        canRequestFallback,
        isSelfMaker,
        submitting,
        isDownloading: downloadingInvoiceId === inv.id,
        onPreviewPrint,
        onDownloadPdf,
        onIssueInvoice,
        onCancelDraft,
        onToggleVerify,
        onRequestFallback,
        onCreateCreditNote,
      }),
      actionsAriaLabel: `Actions for Invoice ${inv.invoice_number}`,
      actionsTitle: "Invoice actions",
      cardActionsAriaLabel: `Quick actions for Invoice ${inv.invoice_number}`,
      cardSubtitle: formatSalesCustomerCardTitle({
        customerName: inv.customer_name,
        customerLocationName: inv.customer_location_name,
        customerPicName: inv.customer_pic_name,
        branchName: inv.branch_name,
        extraParts: [
          inv.so_number ? `SO: ${inv.so_number}` : null,
          `Due: ${inv.due_date ?? "—"}`,
        ],
      }),
      cardMeta: (
        <>
          {inv.ar_verified_by_name ? `Verified by ${inv.ar_verified_by_name} · ` : ""}
          {inv.tax_invoice_no ? `Tax: ${inv.tax_invoice_no} · ` : ""}
          {`Paid: ${formatIdr(inv.paid_amount)} · Credited: ${formatIdr(inv.credited_amount)}`}
        </>
      ),
      cardBreakdown: formatSalesBreakdownLabel(subtotal, taxAmount),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · Qty {totalQty}
          {inv.remaining_balance > 0 ? ` · Open AR ${formatIdr(inv.remaining_balance)}` : ""}
        </span>
      ),
      expandedContent:
        verifyInvoiceId === inv.id ? (
          <SalesInvoiceVerifyForm
            invoiceId={inv.id}
            accounts={accounts}
            cashBankAccountId={cashBankAccountId}
            payAmount={payAmount}
            transferRef={transferRef}
            paymentProofFile={paymentProofFile}
            maxAmount={inv.remaining_balance}
            pendingCreditNotesAmount={inv.pending_credit_notes_amount}
            pendingCreditNotesCount={inv.pending_credit_notes_count}
            isSelfMaker={isSelfMaker}
            submitting={submitting}
            onAccountChange={onAccountChange}
            onAmountChange={onAmountChange}
            onTransferRefChange={onTransferRefChange}
            onPaymentProofChange={onPaymentProofChange}
            onConfirm={(allowOverpayment) => onConfirmVerify(inv.id, allowOverpayment)}
          />
        ) : null,
    };
  });
}
