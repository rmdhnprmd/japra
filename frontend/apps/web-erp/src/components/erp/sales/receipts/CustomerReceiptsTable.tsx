"use client";

import type { CustomerReceiptDto, CustomerReceiptType } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Download, ExternalLink, Eye } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId } from "@/lib/workspace/formatters";
import type { ReceiptSortKey } from "./useCustomerReceiptsWorkspace";

function receiptTypeBadge(type: CustomerReceiptType) {
  if (type === "CUSTOMER_DEPOSIT") {
    return <ErpStatusBadge tone="sky">Deposit (DP)</ErpStatusBadge>;
  }
  if (type === "MULTI_INVOICE") {
    return <ErpStatusBadge tone="lavender">Multi-Invoice</ErpStatusBadge>;
  }
  return <ErpStatusBadge tone="neutral">Invoice</ErpStatusBadge>;
}

interface CustomerReceiptsTableProps {
  receipts: CustomerReceiptDto[];
  isFiltered: boolean;
  sortKey: ReceiptSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: ReceiptSortKey) => void;
  downloadingId: string | null;
  onDownloadPdf: (receipt: CustomerReceiptDto) => void;
}

export function CustomerReceiptsTable({
  receipts,
  isFiltered,
  sortKey,
  sortDir,
  onToggleSort,
  downloadingId,
  onDownloadPdf,
}: CustomerReceiptsTableProps) {
  const router = useRouter();

  return (
    <ErpTableShell
      isEmpty={receipts.length === 0}
      emptyMessage={
        isFiltered
          ? "No customer receipts match the active filters."
          : "No customer receipts recorded yet."
      }
      head={
        <tr>
          <ErpSortableTableHeader
            label="Receipt No"
            column="number"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
            className="px-4 py-2.5"
          />
          <th className="px-4 py-2.5">Type</th>
          <ErpSortableTableHeader
            label="Customer"
            column="customer"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
            className="px-4 py-2.5"
          />
          <ErpSortableTableHeader
            label="Date & Cash/Bank"
            column="date"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
            className="px-4 py-2.5"
          />
          <ErpSortableTableHeader
            label="Received"
            column="received"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
            align="right"
            className="px-4 py-2.5"
          />
          <th className="px-4 py-2.5 text-right">AR (1120)</th>
          <ErpSortableTableHeader
            label="Credit Left (2115)"
            column="unallocated"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
            align="right"
            className="px-4 py-2.5"
          />
          <th className="px-4 py-2.5">Verified By</th>
          <th className="w-12 px-3 py-2.5 text-right">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      }
    >
      {receipts.map((rcpt) => (
        <tr key={rcpt.id} className="transition-colors hover:bg-surface-2/30">
          <td className="whitespace-nowrap px-4 py-3">
            <Link
              href={`/sales/receipts/${rcpt.id}`}
              className="font-mono font-semibold text-accent hover:underline"
            >
              {rcpt.receipt_number}
            </Link>
            {rcpt.invoice_numbers && rcpt.invoice_numbers.length > 0 ? (
              <p className="mt-0.5 line-clamp-1 max-w-[14rem] font-mono text-[11px] text-muted">
                {rcpt.invoice_numbers.join(", ")}
              </p>
            ) : rcpt.so_number ? (
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                SO: {rcpt.so_number}
              </p>
            ) : null}
          </td>
          <td className="whitespace-nowrap px-4 py-3">
            {receiptTypeBadge(rcpt.receipt_type)}
          </td>
          <td className="px-4 py-3">
            <Link
              href={`/sales/customers/${rcpt.customer_id}`}
              className="font-medium text-ink hover:text-accent hover:underline"
            >
              {rcpt.customer_name ?? "Customer"}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
              {rcpt.customer_code ? (
                <span className="font-mono">{rcpt.customer_code}</span>
              ) : null}
              {rcpt.branch_name ? <span>· {rcpt.branch_name}</span> : null}
            </div>
          </td>
          <td className="px-4 py-3 text-xs">
            <div className="font-mono text-ink">{formatDateId(rcpt.payment_date)}</div>
            <div className="mt-0.5 text-[11px] text-muted">
              {rcpt.cash_bank_account_name ?? "Cash/Bank"} ·{" "}
              <span className="font-mono">{rcpt.transfer_reference}</span>
            </div>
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
              rcpt.unallocated_amount > 0
                ? "font-semibold text-[var(--tint-ink-mint)]"
                : "text-muted",
            )}
          >
            {rcpt.unallocated_amount > 0 ? formatIdr(rcpt.unallocated_amount) : "—"}
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
            {rcpt.verified_by_name ?? "—"}
          </td>
          <td className="whitespace-nowrap px-3 py-3 text-right">
            <ErpRowActionMenu
              ariaLabel={`Actions for receipt ${rcpt.receipt_number}`}
              items={[
                {
                  id: "view-detail",
                  label: "View Details",
                  icon: Eye,
                  onSelect: () => router.push(`/sales/receipts/${rcpt.id}`),
                },
                {
                  id: "download-pdf",
                  label:
                    downloadingId === rcpt.id
                      ? "Downloading Kwitansi..."
                      : "Download Kwitansi PDF",
                  icon: Download,
                  disabled: downloadingId === rcpt.id,
                  onSelect: () => onDownloadPdf(rcpt),
                },
                {
                  id: "customer-ledger",
                  label: "Customer Ledger",
                  icon: ExternalLink,
                  onSelect: () => router.push(`/sales/customers/${rcpt.customer_id}`),
                },
              ]}
            />
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
