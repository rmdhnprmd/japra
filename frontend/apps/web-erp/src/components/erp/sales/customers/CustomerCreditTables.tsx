"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { Download, XCircle } from "lucide-react";
import Link from "next/link";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

type CustomerCreditLedger = NonNullable<CustomerDetailDto["credit_ledger"]>;

export function CustomerCreditSourcesTable({
  sources,
}: {
  sources: CustomerCreditLedger["sources"];
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={sources.length === 0}
      emptyMessage="No active credit sources remaining in 2115."
      head={
        <tr>
          <th className="px-4 py-2.5">Source</th>
          <th className="px-4 py-2.5">Branch</th>
          <th className="px-4 py-2.5">Date</th>
          <th className="px-4 py-2.5 text-right">Original Credit</th>
          <th className="px-4 py-2.5 text-right">Remaining (2115)</th>
        </tr>
      }
    >
      {sources.map((src) => (
        <tr
          key={`${src.source_type}-${src.source_id}`}
          className="transition-colors hover:bg-surface-2/40"
        >
          <td className="px-4 py-3">
            <Link
              href={
                src.source_type === "CREDIT_NOTE"
                  ? `/sales/credit-notes/${src.source_id}`
                  : `/sales/receipts/${src.source_id}`
              }
              className="font-mono font-semibold text-accent hover:underline"
            >
              {src.source_number}
            </Link>
            <p className="mt-0.5 text-[11px] text-muted">
              {src.receipt_type === "CUSTOMER_DEPOSIT"
                ? src.so_number
                  ? `Customer Deposit (DP) · ${src.so_number}`
                  : "Customer Deposit (DP)"
                : formatEnumLabel(src.source_type)}
            </p>
          </td>
          <td className="px-4 py-3 text-xs text-muted">{src.branch_name ?? "—"}</td>
          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-muted">
            {formatDateId(src.date)}
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
            {formatIdr(src.original_credit_amount)}
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(src.remaining_amount)}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}

export function CustomerCreditApplicationsTable({
  applications,
}: {
  applications: CustomerCreditLedger["applications"];
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={applications.length === 0}
      emptyMessage="No customer credit applications recorded yet."
      head={
        <tr>
          <th className="px-4 py-2.5">App No</th>
          <th className="px-4 py-2.5">Invoice</th>
          <th className="px-4 py-2.5">Source</th>
          <th className="px-4 py-2.5 text-right">Applied</th>
          <th className="px-4 py-2.5">By & Date</th>
        </tr>
      }
    >
      {applications.map((app) => (
        <tr key={app.id} className="transition-colors hover:bg-surface-2/40">
          <td className="px-4 py-3">
            <div className="font-mono font-semibold text-ink">{app.application_number}</div>
            {app.journal_entry_id ? (
              <Link
                href={`/finance/journals/${app.journal_entry_id}`}
                className="mt-0.5 inline-block text-[11px] text-accent hover:underline"
              >
                View Journal →
              </Link>
            ) : null}
          </td>
          <td className="px-4 py-3">
            <Link
              href={`/sales/invoices/${app.sales_invoice_id}`}
              className="font-mono font-semibold text-accent hover:underline"
            >
              {app.invoice_number}
            </Link>
            {app.branch_name ? (
              <p className="mt-0.5 text-[11px] text-muted">{app.branch_name}</p>
            ) : null}
          </td>
          <td className="px-4 py-3 font-mono text-xs text-muted">
            {app.source_number} ({app.source_type === "CREDIT_NOTE" ? "CN" : "RCV"})
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
            {formatIdr(app.applied_amount)}
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
            <div>{app.applied_by_name ?? "—"}</div>
            <div className="font-mono text-[11px]">{formatDateId(app.application_date)}</div>
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}

export function CustomerCreditRefundsTable({
  refunds,
  canManageCredit,
  submitting,
  downloadingRefundId,
  onDownloadProof,
  onCancelRefund,
}: {
  refunds: CustomerCreditLedger["refunds"];
  canManageCredit: boolean;
  submitting: boolean;
  downloadingRefundId: string | null;
  onDownloadProof: (refundId: string, refundNumber: string) => void;
  onCancelRefund: (refundId: string) => Promise<void>;
}) {
  return (
    <ErpTableShell
      className="rounded-xl border-line/80"
      isEmpty={refunds.length === 0}
      emptyMessage="No customer refund requests submitted yet."
      head={
        <tr>
          <th className="px-4 py-2.5">Refund No</th>
          <th className="px-4 py-2.5">Cash/Bank</th>
          <th className="px-4 py-2.5 text-right">Amount</th>
          <th className="px-4 py-2.5">Status</th>
          <th className="px-4 py-2.5 text-right">Action / Links</th>
        </tr>
      }
    >
      {refunds.map((refund) => (
        <tr key={refund.id} className="transition-colors hover:bg-surface-2/40">
          <td className="px-4 py-3">
            <div className="font-mono font-semibold text-ink">{refund.refund_number}</div>
            <div className="mt-0.5 line-clamp-1 max-w-[14rem] text-[11px] text-muted">
              {refund.reason}
            </div>
          </td>
          <td className="px-4 py-3 text-xs">
            <div className="text-ink">{refund.cash_bank_account_name ?? "—"}</div>
            <div className="font-mono text-[11px] text-muted">
              {formatDateId(refund.refund_date)}
              {refund.branch_name ? ` · ${refund.branch_name}` : ""}
            </div>
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
            {formatIdr(refund.amount)}
          </td>
          <td className="px-4 py-3">
            <ErpStatusBadge tone={resolveErpStatusTone(refund.status, { CANCELLED: "neutral" })}>
              {formatEnumLabel(refund.status)}
            </ErpStatusBadge>
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
            <div className="inline-flex items-center gap-2">
              {refund.has_payment_proof ? (
                <ErpButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={downloadingRefundId === refund.id}
                  className="h-7 gap-1 px-2 text-accent hover:text-accent"
                  onClick={() => onDownloadProof(refund.id, refund.refund_number)}
                >
                  <Download className="size-3.5" aria-hidden />
                  <span>{downloadingRefundId === refund.id ? "..." : "Proof"}</span>
                </ErpButton>
              ) : null}
              {refund.approval_item_id ? (
                <Link
                  href={`/approvals/${refund.approval_item_id}`}
                  className="text-accent hover:underline"
                >
                  Approval →
                </Link>
              ) : null}
              {refund.journal_entry_id ? (
                <Link
                  href={`/finance/journals/${refund.journal_entry_id}`}
                  className="text-accent hover:underline"
                >
                  Journal →
                </Link>
              ) : null}
              {refund.status === "PENDING_APPROVAL" && canManageCredit ? (
                <ErpButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  className="h-7 gap-1 px-2 text-danger hover:text-danger"
                  onClick={() => void onCancelRefund(refund.id)}
                >
                  <XCircle className="size-3.5" aria-hidden />
                  <span>Cancel</span>
                </ErpButton>
              ) : null}
            </div>
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
