"use client";

import type { CustomerReceiptDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ArrowUpRight,
  Calendar,
  Download,
  FileText,
  Landmark,
  Receipt,
  UserCheck,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpSplitDetailShell,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatDateTimeId } from "@/lib/workspace/formatters";
import {
  downloadCustomerReceiptPaymentProof,
  downloadCustomerReceiptPdf,
  fetchCustomerReceiptDetail,
} from "@/lib/workspace/workspaceClient";

function receiptTypeLabel(type: CustomerReceiptDetailDto["receipt_type"]) {
  if (type === "CUSTOMER_DEPOSIT") return "Customer Deposit (DP)";
  if (type === "MULTI_INVOICE") return "Multi-Invoice Receipt";
  return "Invoice Settlement";
}

function receiptTypeTone(type: CustomerReceiptDetailDto["receipt_type"]) {
  if (type === "CUSTOMER_DEPOSIT") return "sky" as const;
  if (type === "MULTI_INVOICE") return "lavender" as const;
  return "neutral" as const;
}

export function CustomerReceiptDetailWorkspace({
  receiptId,
}: {
  receiptId: string;
}) {
  const detail = useErpDocumentDetail<CustomerReceiptDetailDto>({
    documentId: receiptId,
    fetcher: fetchCustomerReceiptDetail,
    errorFallback: "Failed to load Customer Receipt details.",
  });
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingProof, setDownloadingProof] = useState(false);

  const receipt = detail.data;

  async function handleDownloadProof() {
    if (!receipt) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingProof(true);
    try {
      const res = await downloadCustomerReceiptPaymentProof(
        receipt.id,
        receipt.receipt_number,
      );
      if (!res.ok) {
        detail.feedback.setErrorMessage(
          res.error ?? "Failed to download payment proof.",
        );
      }
    } finally {
      setDownloadingProof(false);
    }
  }

  async function handleDownloadPdf() {
    if (!receipt) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingPdf(true);
    try {
      const res = await downloadCustomerReceiptPdf(
        receipt.id,
        `${receipt.receipt_number}.pdf`,
      );
      if (!res.ok) {
        detail.feedback.setErrorMessage(
          res.error ?? "Failed to download Customer Receipt PDF.",
        );
      }
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <ErpSplitDetailShell
      backHref="/sales/receipts"
      backLabel="Back to Receipts"
      icon="sales"
      subNav={<SalesSubNav />}
      title={receipt ? receipt.receipt_number : "Customer Receipt"}
      statusBadge={
        receipt ? (
          <>
            <ErpStatusBadge tone={receiptTypeTone(receipt.receipt_type)}>
              {receiptTypeLabel(receipt.receipt_type)}
            </ErpStatusBadge>
            <ErpStatusBadge tone="mint">{receipt.status}</ErpStatusBadge>
          </>
        ) : undefined
      }
      subtitle={
        receipt
          ? `${receipt.customer_name ?? "Customer"} · Ref ${receipt.transfer_reference}`
          : undefined
      }
      headerActions={
        receipt ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="lg"
              disabled={downloadingPdf}
              className="gap-1.5"
              onClick={() => void handleDownloadPdf()}
            >
              <Download className="size-3.5" aria-hidden />
              <span>{downloadingPdf ? "Downloading..." : "Download Kwitansi PDF"}</span>
            </ErpButton>
            {receipt.has_payment_proof ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={downloadingProof}
                className="gap-1.5"
                onClick={() => void handleDownloadProof()}
              >
                <Download className="size-3.5" aria-hidden />
                <span>{downloadingProof ? "Downloading..." : "Download Proof"}</span>
              </ErpButton>
            ) : null}
            {receipt.journal_entry_id ? (
              <ErpLinkButton
                href={`/finance/journals/${receipt.journal_entry_id}`}
                variant="secondary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
              >
                <Receipt className="size-3.5" aria-hidden />
                <span>{receipt.journal_number ?? "View GL Journal"}</span>
              </ErpLinkButton>
            ) : null}
            <ErpLinkButton
              href={`/sales/customers/${receipt.customer_id}`}
              variant="primary"
              size="sm"
              rounded="lg"
              className="gap-1.5"
            >
              <span>Customer Ledger</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </ErpLinkButton>
          </div>
        ) : null
      }
      loading={detail.loading}
      notFound={detail.notFound}
      notFoundMessage="The requested Customer Receipt could not be found."
      errorMessage={detail.feedback.errorMessage}
      onRetry={() => void detail.reload()}
      mainCanvas={
        receipt ? (
          <ErpSplitFormCanvas>
            <ErpSplitFormSection
              title="Receipt Overview"
              description="Verified customer bank transfer metadata and linked commercial documents."
            >
              <ErpDetailFieldGrid>
                <ErpDetailField icon={UserCheck} label="Customer">
                  <Link
                    href={`/sales/customers/${receipt.customer_id}`}
                    className="font-medium text-accent hover:underline"
                  >
                    {receipt.customer_name ?? "Customer"}
                  </Link>
                  {receipt.customer_code ? (
                    <span className="ml-1.5 font-mono text-xs text-muted">
                      ({receipt.customer_code})
                    </span>
                  ) : null}
                </ErpDetailField>

                <ErpDetailField icon={Landmark} label="Cash / Bank & Branch">
                  <div>{receipt.cash_bank_account_name ?? "—"}</div>
                  <div className="text-xs text-muted">
                    {receipt.branch_name ?? "—"}
                  </div>
                </ErpDetailField>

                <ErpDetailField icon={Calendar} label="Payment Date" mono>
                  {formatDateId(receipt.payment_date)}
                </ErpDetailField>

                <ErpDetailField icon={FileText} label="Transfer Reference" mono>
                  {receipt.transfer_reference}
                </ErpDetailField>

                {receipt.sales_order_id ? (
                  <ErpDetailField icon={FileText} label="Linked Sales Order">
                    <Link
                      href={`/sales/orders/${receipt.sales_order_id}`}
                      className="inline-flex items-center gap-1 font-mono font-medium text-accent hover:underline"
                    >
                      <span>{receipt.so_number ?? receipt.sales_order_id}</span>
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </Link>
                  </ErpDetailField>
                ) : null}

                <ErpDetailField icon={UserCheck} label="Verified By">
                  <div>{receipt.verified_by_name ?? "—"}</div>
                  {receipt.verified_at ? (
                    <div className="font-mono text-xs text-muted">
                      {formatDateTimeId(receipt.verified_at)}
                    </div>
                  ) : null}
                </ErpDetailField>
              </ErpDetailFieldGrid>

              {receipt.notes ? (
                <ErpCallout tone="neutral" size="sm" className="mt-5">
                  <span className="font-medium text-ink">Notes:</span> {receipt.notes}
                </ErpCallout>
              ) : null}
            </ErpSplitFormSection>

            <ErpSplitFormSection
              title="Direct Invoice Allocations (1120)"
              description="Invoices settled immediately at receipt verification time."
              actions={
                <span className="font-mono text-xs tabular-nums text-muted">
                  {receipt.allocations.length}{" "}
                  {receipt.allocations.length === 1 ? "invoice" : "invoices"}
                </span>
              }
            >
              <ErpTableShell
                className="rounded-xl border-line/80"
                isEmpty={receipt.allocations.length === 0}
                emptyMessage="No direct invoice allocations on this receipt (recorded as Customer Deposit / Liability 2115)."
                head={
                  <tr>
                    <th className="px-4 py-2.5">Invoice</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Invoice Total</th>
                    <th className="px-4 py-2.5 text-right">Allocated (1120)</th>
                  </tr>
                }
              >
                {receipt.allocations.map((alloc) => (
                  <tr
                    key={alloc.id}
                    className="transition-colors hover:bg-surface-2/30"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/sales/invoices/${alloc.sales_invoice_id}`}
                        className="font-mono font-semibold text-accent hover:underline"
                      >
                        {alloc.invoice_number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                      {formatDateId(alloc.due_date)}
                    </td>
                    <td className="px-4 py-3">
                      {alloc.invoice_status ? (
                        <ErpStatusBadge
                          tone={alloc.invoice_status === "PAID" ? "mint" : "warning"}
                        >
                          {alloc.invoice_status}
                        </ErpStatusBadge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                      {alloc.invoice_total !== null
                        ? formatIdr(alloc.invoice_total)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                      {formatIdr(alloc.allocated_amount)}
                    </td>
                  </tr>
                ))}
              </ErpTableShell>
            </ErpSplitFormSection>

            {receipt.credit_applications.length > 0 ? (
              <ErpSplitFormSection
                title="Subsequent Credit Applications (2115 → 1120)"
                description="Later invoices settled using the unallocated credit or deposit held on this receipt."
                actions={
                  <span className="font-mono text-xs tabular-nums text-muted">
                    {receipt.credit_applications.length}{" "}
                    {receipt.credit_applications.length === 1
                      ? "application"
                      : "applications"}
                  </span>
                }
              >
                <ErpTableShell
                  className="rounded-xl border-line/80"
                  head={
                    <tr>
                      <th className="px-4 py-2.5">Application No</th>
                      <th className="px-4 py-2.5">Invoice</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Applied</th>
                      <th className="px-4 py-2.5">By & Journal</th>
                    </tr>
                  }
                >
                  {receipt.credit_applications.map((app) => (
                    <tr
                      key={app.id}
                      className="transition-colors hover:bg-surface-2/30"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-ink">
                        {app.application_number}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/sales/invoices/${app.sales_invoice_id}`}
                          className="font-mono font-semibold text-accent hover:underline"
                        >
                          {app.invoice_number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                        {formatDateId(app.application_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--tint-ink-mint)]">
                        {formatIdr(app.applied_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        <div>{app.applied_by_name ?? "—"}</div>
                        {app.journal_entry_id ? (
                          <Link
                            href={`/finance/journals/${app.journal_entry_id}`}
                            className="text-accent hover:underline"
                          >
                            View Journal →
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </ErpTableShell>
              </ErpSplitFormSection>
            ) : null}
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={
        receipt ? (
          <ErpDetailRail>
            <ErpDetailRailSection>
              <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
                <Wallet className="size-3.5 text-accent" aria-hidden />
                <span>Gross Amount Received</span>
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {formatIdr(receipt.received_amount)}
              </p>

              <ErpDetailSpecList
                className="mt-5"
                rows={[
                  {
                    label: "Allocated to AR (1120)",
                    value: formatIdr(receipt.allocated_amount),
                    mono: true,
                    tone: receipt.allocated_amount > 0 ? "positive" : undefined,
                  },
                  {
                    label: "Refunded via Cash/Bank",
                    value: formatIdr(receipt.refunded_amount),
                    mono: true,
                  },
                  {
                    label: "Remaining Credit (2115)",
                    value: formatIdr(receipt.unallocated_amount),
                    mono: true,
                    tone: receipt.unallocated_amount > 0 ? "warning" : undefined,
                  },
                ]}
              />

              {receipt.unallocated_amount > 0 ? (
                <div className="mt-5 space-y-2.5 border-t border-line/80 pt-4">
                  <ErpCallout tone="accent" size="sm">
                    <span className="font-mono font-semibold">
                      {formatIdr(receipt.unallocated_amount)}
                    </span>{" "}
                    remains available in Customer Credit Liability (2115) for invoice offset or refund.
                  </ErpCallout>
                  <ErpLinkButton
                    href={`/sales/customers/${receipt.customer_id}`}
                    variant="primary"
                    size="sm"
                    rounded="xl"
                    fullWidth
                    className="gap-1.5"
                  >
                    <span>Manage Credit on Customer Page</span>
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </ErpLinkButton>
                </div>
              ) : null}
            </ErpDetailRailSection>
          </ErpDetailRail>
        ) : null
      }
    />
  );
}
