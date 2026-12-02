"use client";

import type { CashBankAccountDto, SalesInvoiceDto, SalesInvoiceStatus } from "@japra/api-contract";
import Link from "next/link";
import { useState } from "react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "../shared/salesDocumentUtils";
import { buildSalesInvoiceRowActions } from "./buildSalesInvoiceRowActions";
import { SalesInvoiceVerifyForm } from "./SalesInvoiceVerifyForm";

interface SalesInvoicesListProps {
  invoices: SalesInvoiceDto[];
  isFiltered?: boolean;
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canVerifyAr: boolean;
  submitting: boolean;
  downloadingInvoiceId?: string | null;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onVerifyAr: (
    invoiceId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) => Promise<boolean>;
  onRequestFallback: (
    inv: SalesInvoiceDto,
    payload: { cash_bank_account_id?: string; transfer_reference: string },
  ) => Promise<void>;
}

function getInvoiceBadgeTone(status: SalesInvoiceStatus): ErpStatusBadgeTone {
  if (status === "VOIDED") return "danger";
  if (status === "OVERDUE") return "warning";
  if (status === "PAID") return "mint";
  if (status === "PARTIALLY_PAID") return "sky";
  return "neutral";
}

export function SalesInvoicesList({
  invoices,
  isFiltered = false,
  accounts,
  currentUserId,
  canVerifyAr,
  submitting,
  downloadingInvoiceId = null,
  onPreviewPrint,
  onDownloadPdf,
  onVerifyAr,
  onRequestFallback,
}: SalesInvoicesListProps) {
  const [verifyInvoiceId, setVerifyInvoiceId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  if (invoices.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Sales Invoices match the current filter."
            : "No Sales Invoices issued yet."
        }
      />
    );
  }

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

  return (
    <div className="space-y-3">
      {invoices.map((inv) => {
        const isOpen = ["ISSUED", "PARTIALLY_PAID"].includes(inv.status);
        const isSelfMaker = inv.created_by === currentUserId;
        const badgeTone = getInvoiceBadgeTone(inv.status);
        const subtotal = inv.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
        const { taxAmount } = computeSalesCardAmounts(inv.total_amount, subtotal);
        const breakdown = formatSalesBreakdownLabel(subtotal, taxAmount);
        const totalQty = inv.lines.reduce((sum, line) => sum + line.qty, 0);
        const itemLabel = inv.lines.length === 1 ? "1 item" : `${inv.lines.length} items`;
        const detailHref = `/sales/invoices/${inv.id}`;

        const quickActions = buildSalesInvoiceRowActions({
          invoice: inv,
          isOpen,
          canVerifyAr,
          isSelfMaker,
          submitting,
          isDownloading: downloadingInvoiceId === inv.id,
          onPreviewPrint,
          onDownloadPdf,
          onToggleVerify: handleToggleVerify,
          onRequestFallback: (target) => {
            void onRequestFallback(target, {
              cash_bank_account_id: cashBankAccountId || accounts[0]?.id,
              transfer_reference: transferRef.trim() || `AR-REQ-${target.invoice_number}`,
            });
          },
        });

        return (
          <ErpDocumentCard
            key={inv.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {inv.invoice_number}
              </Link>
            }
            badges={<ErpStatusBadge tone={badgeTone}>{formatEnumLabel(inv.status)}</ErpStatusBadge>}
            subtitle={
              <>
                {inv.customer_name ?? "Customer"}
                {inv.branch_name ? ` · ${inv.branch_name}` : ""}
                {inv.so_number ? ` · SO: ${inv.so_number}` : ""}
                {` · Due: ${inv.due_date ?? "—"}`}
              </>
            }
            meta={
              <>
                {inv.created_at
                  ? `Issued ${formatDateTimeId(inv.created_at)}${inv.created_by_name ? ` by ${inv.created_by_name}` : ""}`
                  : "Issued"}
                {inv.ar_verified_by_name ? ` · Verified by ${inv.ar_verified_by_name}` : ""}
                {inv.tax_invoice_no ? ` · Tax: ${inv.tax_invoice_no}` : ""}
                {` · Paid: ${formatIdr(inv.paid_amount)} · Credited: ${formatIdr(inv.credited_amount)}`}
              </>
            }
            totalAmount={formatIdr(inv.total_amount)}
            breakdown={breakdown}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · Qty {totalQty}
                {inv.remaining_balance > 0
                  ? ` · Open AR ${formatIdr(inv.remaining_balance)}`
                  : ""}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for Invoice ${inv.invoice_number}`}
            detailHref={detailHref}
            detailLabel="Details"
            afterFooter={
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
              ) : null
            }
          />
        );
      })}
    </div>
  );
}
