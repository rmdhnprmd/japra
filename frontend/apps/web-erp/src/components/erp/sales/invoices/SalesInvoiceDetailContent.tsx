"use client";

import type { SalesInvoiceDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ArrowUpRight,
  Calendar,
  Download,
  FileCheck2,
  FileText,
  Landmark,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { downloadCustomerReceiptPaymentProof } from "@/lib/workspace/workspaceClient";

export { SalesInvoiceDetailLinesSection } from "./SalesInvoiceDetailLinesSection";
export { SalesInvoiceDetailSidebar } from "./SalesInvoiceDetailSidebar";
export { SalesInvoiceVerifySection } from "./SalesInvoiceVerifySection";

export function SalesInvoiceDetailOverviewSection({
  invoice,
}: {
  invoice: SalesInvoiceDetailDto;
}) {
  const isOverdue = invoice.status === "OVERDUE";

  return (
    <section
      aria-label="Customer and invoice overview"
      className="py-7 first:pt-0"
    >
      <SalesDetailCustomerIdentityHeader
        customerId={invoice.customer_id}
        customerName={invoice.customer_name}
        customerCode={invoice.customer_code}
        customerAvatarDataUrl={invoice.customer_avatar_data_url}
        customerLocationName={invoice.customer_location_name}
        documentNumber={invoice.invoice_number}
        documentNumberLabel="invoice number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={invoice.customer_pic_name}
          email={invoice.customer_email}
          phone={invoice.customer_phone}
        />

        <ErpDetailField
          icon={FileText}
          label="Linked Sales Order"
          muted={!invoice.sales_order_id}
        >
          {invoice.sales_order_id ? (
            <Link
              href={`/sales/orders/${invoice.sales_order_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{invoice.so_number ?? invoice.sales_order_id}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Standalone Invoice"
          )}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={invoice.branch_name}
          branchCode={invoice.branch_code}
        />

        <ErpDetailField
          icon={Calendar}
          label="Due Date"
          mono
          muted={!invoice.due_date}
        >
          {invoice.due_date ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className={cn(isOverdue && "text-warning")}>
                {invoice.due_date}
              </span>
              {isOverdue ? (
                <ErpStatusBadge tone="warning" shape="pill">
                  Overdue
                </ErpStatusBadge>
              ) : null}
            </span>
          ) : (
            "Not specified"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Receipt}
          label="Tax Invoice (Faktur)"
          mono
          muted={!invoice.tax_invoice_no}
        >
          {invoice.tax_invoice_no ? (
            <span className="inline-flex items-center gap-1.5">
              <span>{invoice.tax_invoice_no}</span>
              <ErpCopyButton
                value={invoice.tax_invoice_no}
                ariaLabel="Copy tax invoice number"
                title={`Copy ${invoice.tax_invoice_no}`}
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          ) : (
            "Not assigned"
          )}
        </ErpDetailField>

        {invoice.ar_payment_reference ? (
          <ErpDetailField icon={Landmark} label="AR Payment Reference" mono>
            <span className="inline-flex items-center gap-1.5">
              <span>{invoice.ar_payment_reference}</span>
              <ErpCopyButton
                value={invoice.ar_payment_reference}
                ariaLabel="Copy AR payment reference"
                title={`Copy ${invoice.ar_payment_reference}`}
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          </ErpDetailField>
        ) : (
          <ErpDetailField
            icon={FileCheck2}
            label="Customer NPWP"
            mono
            muted={!invoice.customer_npwp}
          >
            {invoice.customer_npwp || "Not registered"}
          </ErpDetailField>
        )}
      </ErpDetailFieldGrid>
    </section>
  );
}

export function SalesInvoiceReceiptsSection({
  invoice,
  onDownloadError,
}: {
  invoice: SalesInvoiceDetailDto;
  onDownloadError?: (message: string) => void;
}) {
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);
  const receipts = invoice.ar_receipts ?? [];
  if (receipts.length === 0) return null;

  async function handleDownloadProof(receiptId: string, receiptNumber: string) {
    setDownloadingReceiptId(receiptId);
    try {
      const res = await downloadCustomerReceiptPaymentProof(receiptId, receiptNumber);
      if (!res.ok) {
        onDownloadError?.(res.error ?? "Failed to download payment proof.");
      }
    } finally {
      setDownloadingReceiptId(null);
    }
  }

  return (
    <ErpSplitFormSection
      title="AR Receipts & Allocations"
      description="Verified customer cash/bank transfers, AR (1120) allocations, and any Customer Overpayment Liability (2115) generated."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {receipts.length} {receipts.length === 1 ? "receipt" : "receipts"}
        </span>
      }
    >
      <div className="space-y-2.5 sm:hidden">
        {receipts.map((rcpt) => (
          <div
            key={rcpt.id}
            className="rounded-xl border border-line bg-surface p-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link
                  href={`/sales/receipts/${rcpt.id}`}
                  className="font-mono font-semibold text-accent hover:underline"
                >
                  {rcpt.receipt_number}
                </Link>
                <div className="mt-0.5 text-[11px] text-muted">
                  {rcpt.cash_bank_account_name ?? "Cash/Bank"} · {rcpt.payment_date ?? "—"}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  Ref: {rcpt.transfer_reference}
                </div>
                {rcpt.has_payment_proof ? (
                  <ErpButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={downloadingReceiptId === rcpt.id}
                    className="mt-1.5 h-6 gap-1 px-1.5 text-[11px] text-accent hover:text-accent"
                    onClick={() => void handleDownloadProof(rcpt.id, rcpt.receipt_number)}
                  >
                    <Download className="size-3" aria-hidden />
                    <span>{downloadingReceiptId === rcpt.id ? "Downloading..." : "Proof"}</span>
                  </ErpButton>
                ) : null}
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="font-semibold text-ink">
                  {formatIdr(rcpt.received_amount)}
                </div>
                <div className="text-[11px] text-muted">
                  AR: {formatIdr(rcpt.allocated_amount)}
                </div>
                {rcpt.unallocated_amount > 0 ? (
                  <div className="text-[11px] text-warning">
                    Credit (2115): {formatIdr(rcpt.unallocated_amount)}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      <ErpTableShell
        className="hidden sm:block"
        head={
          <tr>
            <th className="px-4 py-2.5">Receipt No</th>
            <th className="px-4 py-2.5">Date</th>
            <th className="px-4 py-2.5">Cash/Bank & Ref</th>
            <th className="px-4 py-2.5 text-right">Received</th>
            <th className="px-4 py-2.5 text-right">AR (1120)</th>
            <th className="px-4 py-2.5 text-right">Credit (2115)</th>
            <th className="px-4 py-2.5">Verified By</th>
          </tr>
        }
      >
        {receipts.map((rcpt) => (
          <tr
            key={rcpt.id}
            className="transition-colors hover:bg-surface-2/30"
          >
            <td className="whitespace-nowrap px-4 py-3 font-mono font-medium">
              <Link
                href={`/sales/receipts/${rcpt.id}`}
                className="text-accent hover:underline"
              >
                {rcpt.receipt_number}
              </Link>
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-mono text-muted">
              {rcpt.payment_date ?? "—"}
            </td>
            <td className="px-4 py-3">
              <div className="text-ink">{rcpt.cash_bank_account_name ?? "Cash/Bank"}</div>
              <div className="mt-0.5 font-mono text-[11px] text-muted">
                {rcpt.transfer_reference}
              </div>
              {rcpt.has_payment_proof ? (
                <ErpButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={downloadingReceiptId === rcpt.id}
                  className="mt-1 h-6 gap-1 px-1.5 text-[11px] text-accent hover:text-accent"
                  onClick={() => void handleDownloadProof(rcpt.id, rcpt.receipt_number)}
                >
                  <Download className="size-3" aria-hidden />
                  <span>{downloadingReceiptId === rcpt.id ? "Downloading..." : "Proof"}</span>
                </ErpButton>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(rcpt.received_amount)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {formatIdr(rcpt.allocated_amount)}
            </td>
            <td
              className={cn(
                "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums",
                rcpt.unallocated_amount > 0 ? "font-medium text-warning" : "text-muted",
              )}
            >
              {rcpt.unallocated_amount > 0 ? formatIdr(rcpt.unallocated_amount) : "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-muted">
              {rcpt.verified_by_name ?? "—"}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </ErpSplitFormSection>
  );
}

export function SalesInvoiceCreditApplicationsSection({
  invoice,
}: {
  invoice: SalesInvoiceDetailDto;
}) {
  const apps = invoice.credit_applications ?? [];
  if (apps.length === 0) return null;

  return (
    <ErpSplitFormSection
      title="Customer Credit Applications (2115 → 1120)"
      description="Non-cash AR settlements offset using this customer's unused overpayment or post-paid credit note balance."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {apps.length} {apps.length === 1 ? "slice" : "slices"}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Application No</th>
            <th className="px-4 py-2.5">Date</th>
            <th className="px-4 py-2.5">Credit Source</th>
            <th className="px-4 py-2.5 text-right">Applied (2115 → 1120)</th>
            <th className="px-4 py-2.5">Applied By</th>
            <th className="px-4 py-2.5 text-right">Journal</th>
          </tr>
        }
      >
        {apps.map((app) => (
          <tr key={app.id} className="transition-colors hover:bg-surface-2/30">
            <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-ink">
              {app.application_number}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-mono text-muted">
              {app.application_date ?? "—"}
            </td>
            <td className="px-4 py-3 font-mono text-xs text-ink">
              {app.source_number} ({app.source_type === "CREDIT_NOTE" ? "CN" : "RCV"})
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--tint-ink-mint)]">
              {formatIdr(app.applied_amount)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-muted">
              {app.applied_by_name ?? "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
              {app.journal_entry_id ? (
                <Link
                  href={`/finance/journals/${app.journal_entry_id}`}
                  className="text-accent hover:underline"
                >
                  Journal →
                </Link>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </ErpSplitFormSection>
  );
}
