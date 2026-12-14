"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import { Download, Wallet, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { InlineButtonTabBar } from "@/components/erp/shared/navigation/ErpInlineTabBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";
import { cn } from "@/lib/utils";
import { downloadCustomerRefundPaymentProof } from "@/lib/workspace/workspaceClient";

type CreditLedgerTab = "sources" | "applications" | "refunds";

const REFUND_STATUS_TONES = {
  POSTED: "mint",
  PENDING_APPROVAL: "warning",
  REJECTED: "danger",
  CANCELLED: "neutral",
} as const;

export function CustomerCreditSection({
  customer,
  canManageCredit,
  submitting,
  onCancelRefund,
  onDownloadError,
}: {
  customer: CustomerDetailDto;
  canManageCredit: boolean;
  submitting: boolean;
  onCancelRefund: (refundId: string) => Promise<void>;
  onDownloadError?: (message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<CreditLedgerTab>("sources");
  const [downloadingRefundId, setDownloadingRefundId] = useState<string | null>(null);
  const ledger = customer.credit_ledger;

  if (!ledger) return null;

  async function handleDownloadProof(refundId: string, refundNumber: string) {
    setDownloadingRefundId(refundId);
    try {
      const res = await downloadCustomerRefundPaymentProof(
        customer.id,
        refundId,
        refundNumber,
      );
      if (!res.ok) {
        onDownloadError?.(res.error ?? "Failed to download refund payment proof.");
      }
    } finally {
      setDownloadingRefundId(null);
    }
  }

  const hasAnyCreditActivity =
    ledger.gross_credit_balance > 0 ||
    ledger.reserved_refund_balance > 0 ||
    ledger.sources.length > 0 ||
    ledger.applications.length > 0 ||
    ledger.refunds.length > 0;

  if (!hasAnyCreditActivity) return null;

  return (
    <ErpSplitFormSection
      title="Customer Overpayment Credit (2115)"
      description="Unallocated customer transfers and post-paid credit note surpluses available to offset invoices or refund."
      actions={
        <InlineButtonTabBar<CreditLedgerTab>
          ariaLabel="Customer credit ledger"
          activeKey={activeTab}
          onChange={setActiveTab}
          size="sm"
          tone="surface"
          items={[
            { key: "sources", label: "Credit Sources", count: ledger.sources.length },
            { key: "applications", label: "Applied", count: ledger.applications.length },
            { key: "refunds", label: "Refunds", count: ledger.refunds.length },
          ]}
        />
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <Wallet className="size-3.5 text-accent" aria-hidden />
            <span>Gross Liability (2115)</span>
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink">
            {formatIdr(ledger.gross_credit_balance)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-muted">Reserved (Pending Refund)</p>
          <p
            className={cn(
              "mt-1 font-mono text-sm font-semibold tabular-nums",
              ledger.reserved_refund_balance > 0 ? "text-warning" : "text-muted",
            )}
          >
            {formatIdr(ledger.reserved_refund_balance)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-muted">Available to Apply / Refund</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(ledger.available_credit_balance)}
          </p>
        </div>
      </div>

      {activeTab === "sources" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={ledger.sources.length === 0}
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
          {ledger.sources.map((src) => (
            <tr key={`${src.source_type}-${src.source_id}`} className="transition-colors hover:bg-surface-2/40">
              <td className="px-4 py-3">
                {src.source_type === "CREDIT_NOTE" ? (
                  <Link
                    href={`/sales/credit-notes/${src.source_id}`}
                    className="font-mono font-semibold text-accent hover:underline"
                  >
                    {src.source_number}
                  </Link>
                ) : (
                  <Link
                    href={`/sales/receipts/${src.source_id}`}
                    className="font-mono font-semibold text-accent hover:underline"
                  >
                    {src.source_number}
                  </Link>
                )}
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
      ) : null}

      {activeTab === "applications" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={ledger.applications.length === 0}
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
          {ledger.applications.map((app) => (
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
      ) : null}

      {activeTab === "refunds" ? (
        <ErpTableShell
          className="rounded-xl border-line/80"
          isEmpty={ledger.refunds.length === 0}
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
          {ledger.refunds.map((refund) => (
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
                <ErpStatusBadge tone={resolveErpStatusTone(refund.status, REFUND_STATUS_TONES)}>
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
                      onClick={() =>
                        void handleDownloadProof(refund.id, refund.refund_number)
                      }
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
      ) : null}
    </ErpSplitFormSection>
  );
}
