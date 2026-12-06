"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { InvoiceSortKey } from "./useInvoicesArWorkspace";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  buildSalesDocumentPartyFields,
  buildSalesTableSortConfig,
  computeSalesCardAmounts,
  formatSalesBreakdownLabel,
  summarizeSalesLines,
} from "../shared/salesDocumentUtils";
import { buildSalesInvoiceRowActions } from "./buildSalesInvoiceRowActions";
import { SalesInvoiceVerifyForm } from "./SalesInvoiceVerifyForm";
import { formatSalesCustomerCardTitle } from "../shared/SalesCustomerPartyMeta";

interface SalesInvoicesListProps {
  invoices: SalesInvoiceDto[];
  isFiltered?: boolean;
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  submitting: boolean;
  downloadingInvoiceId?: string | null;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onIssueInvoice: (inv: SalesInvoiceDto) => void;
  onCancelDraft: (inv: SalesInvoiceDto) => void;
  onVerifyAr: (
    invoiceId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) => Promise<boolean>;
  onRequestFallback: (
    inv: SalesInvoiceDto,
    payload: { cash_bank_account_id?: string; transfer_reference: string },
  ) => Promise<void>;
  sort?: Omit<ErpDocumentTableSortConfig<InvoiceSortKey>, "columns">;
}

const INVOICE_TONE_OVERRIDES = {
  DRAFT: "neutral",
  ISSUED: "neutral",
  OVERDUE: "warning",
} as const;

export function SalesInvoicesList({
  invoices,
  isFiltered = false,
  accounts,
  currentUserId,
  canCreateInvoice,
  canVerifyAr,
  submitting,
  downloadingInvoiceId = null,
  onPreviewPrint,
  onDownloadPdf,
  onIssueInvoice,
  onCancelDraft,
  onVerifyAr,
  onRequestFallback,
  sort,
}: SalesInvoicesListProps) {
  const [verifyInvoiceId, setVerifyInvoiceId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  async function handleConfirmVerify(invoiceId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await onVerifyAr(invoiceId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    if (ok) {
      setVerifyInvoiceId(null);
      setTransferRef("");
    }
  }

  function handleToggleVerify(inv: SalesInvoiceDto) {
    setVerifyInvoiceId(verifyInvoiceId === inv.id ? null : inv.id);
    setPayAmount(String(inv.remaining_balance));
    if (!cashBankAccountId && accounts[0]) setCashBankAccountId(accounts[0].id);
  }

  const rows: ErpDocumentTableListRow[] = invoices.map((inv) => {
    const isOpen = ["ISSUED", "PARTIALLY_PAID"].includes(inv.status);
    const isSelfMaker = inv.created_by === currentUserId;
    const subtotal = inv.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
    const { taxAmount } = computeSalesCardAmounts(inv.total_amount, subtotal);
    const { itemLabel, totalQty } = summarizeSalesLines(inv.lines, (line) => line.qty);

    return {
      id: inv.id,
      detailHref: `/sales/invoices/${inv.id}`,
      documentNumber: inv.invoice_number,
      documentSubtext: inv.so_number ? `SO: ${inv.so_number}` : undefined,
      documentSubtextMono: true,
      middleCell: <span className="font-mono text-muted">{inv.due_date ?? "—"}</span>,
      ...buildSalesDocumentPartyFields(inv),
      totalAmount: formatIdr(inv.total_amount),
      totalSubtext:
        inv.remaining_balance > 0 ? (
          <p
            className={
              inv.status === "OVERDUE"
                ? "mt-0.5 text-[10.5px] text-warning"
                : "mt-0.5 text-[10.5px] text-muted"
            }
          >
            Open: {formatIdr(inv.remaining_balance)}
          </p>
        ) : null,
      statusLabel: formatEnumLabel(inv.status),
      statusTone: resolveErpStatusTone(inv.status, INVOICE_TONE_OVERRIDES),
      actions: buildSalesInvoiceRowActions({
        invoice: inv,
        isOpen,
        canCreateInvoice,
        canVerifyAr,
        isSelfMaker,
        submitting,
        isDownloading: downloadingInvoiceId === inv.id,
        onPreviewPrint,
        onDownloadPdf,
        onIssueInvoice,
        onCancelDraft,
        onToggleVerify: handleToggleVerify,
        onRequestFallback: (target) => {
          void onRequestFallback(target, {
            cash_bank_account_id: cashBankAccountId || accounts[0]?.id,
            transfer_reference: transferRef.trim() || `AR-REQ-${target.invoice_number}`,
          });
        },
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
            accounts={accounts}
            cashBankAccountId={cashBankAccountId}
            payAmount={payAmount}
            transferRef={transferRef}
            submitting={submitting}
            onAccountChange={setCashBankAccountId}
            onAmountChange={setPayAmount}
            onTransferRefChange={setTransferRef}
            onConfirm={() => void handleConfirmVerify(inv.id)}
          />
        ) : null,
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={buildSalesTableSortConfig(sort, "due_date")}
      emptyMessage={
        isFiltered
          ? "No Sales Invoices match the current filter."
          : "No Sales Invoices issued yet."
      }
      documentHeader="Invoice"
      partyHeader="Customer"
      middleHeader="Due Date"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
