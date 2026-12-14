"use client";

import type { CustomerReceiptDto, CustomerReceiptType } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Download, ExternalLink, Eye, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { cn } from "@/lib/utils";
import { formatDateId } from "@/lib/workspace/formatters";
import {
  downloadCustomerReceiptPdf,
  downloadCustomerReceiptsCsv,
  fetchCustomerReceipts,
} from "@/lib/workspace/workspaceClient";

type ReceiptFilterTab = "ALL" | CustomerReceiptType;
type ReceiptSortKey = "number" | "date" | "customer" | "received" | "unallocated";

const RECEIPT_TYPE_TABS: ReadonlyArray<StatusLabelOption<ReceiptFilterTab>> = [
  { key: "ALL", label: "All Receipts" },
  { key: "INVOICE_PAYMENT", label: "Invoice Settlement" },
  { key: "MULTI_INVOICE", label: "Multi-Invoice" },
  { key: "CUSTOMER_DEPOSIT", label: "Customer Deposit (DP)" },
];

const RECEIPT_SORT_DIRS: Partial<Record<ReceiptSortKey, ErpSortDir>> = {
  number: "asc",
  date: "desc",
  customer: "asc",
  received: "desc",
  unallocated: "desc",
};

function receiptTypeBadge(type: CustomerReceiptType) {
  if (type === "CUSTOMER_DEPOSIT") {
    return <ErpStatusBadge tone="sky">Deposit (DP)</ErpStatusBadge>;
  }
  if (type === "MULTI_INVOICE") {
    return <ErpStatusBadge tone="lavender">Multi-Invoice</ErpStatusBadge>;
  }
  return <ErpStatusBadge tone="neutral">Invoice</ErpStatusBadge>;
}

function CustomerReceiptsWorkspaceContent() {
  const router = useRouter();
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [receipts, setReceipts] = useState<CustomerReceiptDto[]>([]);
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);
  const [unallocatedCount, setUnallocatedCount] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filter = useErpServerListFilter<ReceiptFilterTab, ReceiptSortKey>(RECEIPT_TYPE_TABS, {
    branchKey: branchParam,
    defaultSortDirs: RECEIPT_SORT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts, resetPage } = filter;

  const canCreateReceipt = canOperationalMutate(context, "sales.verify_ar");

  useEffect(() => {
    resetPage();
  }, [unallocatedOnly, resetPage]);

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCustomerReceipts({
        q: filter.debouncedSearch,
        receipt_type: filter.statusFilter,
        unallocated_only: unallocatedOnly,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setReceipts(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setStatusCounts(res.data.type_counts ?? null);
        setUnallocatedCount(res.data.unallocated_count ?? 0);
      } else {
        handleApiError(res.data, "Failed to load Customer Receipts.");
      }
    },
    [
      filter.debouncedSearch,
      filter.statusFilter,
      filter.page,
      filter.perPage,
      filter.sortKey,
      filter.sortDir,
      unallocatedOnly,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadCustomerReceiptsCsv({
        branch_id: branchParam,
        receipt_type: filter.statusFilter,
        unallocated_only: unallocatedOnly,
        q: filter.debouncedSearch,
        sort: filter.sortKey,
        dir: filter.sortDir,
      }),
    [
      branchParam,
      filter.statusFilter,
      unallocatedOnly,
      filter.debouncedSearch,
      filter.sortKey,
      filter.sortDir,
    ],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to export Customer Receipts CSV.",
  });

  async function handleDownloadPdf(rcpt: CustomerReceiptDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(rcpt.id);
    try {
      const res = await downloadCustomerReceiptPdf(rcpt.id, `${rcpt.receipt_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download Customer Receipt PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <ErpListWorkspaceShell<ReceiptFilterTab>
      title="Customer Receipts & Deposits"
      description="Record single or multi-invoice lump-sum customer transfers and pre-invoice Sales Order deposits (Uang Muka / DP)."
      search={{
        id: "customer-receipt-search",
        name: "customer_receipt_search",
        ariaLabel: "Filter receipts by RCV number, transfer reference, customer, invoice, or SO",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter RCV / Ref / Customer / Invoice / SO...",
        containerClassName: "sm:w-80",
      }}
      createAction={{
        href: "/sales/receipts/create",
        label: "Record Receipt / Deposit",
        visible: canCreateReceipt,
      }}
      refreshAction={{
        refreshing: loading,
        disabled: loading,
        onClick: () => void reload(),
        ariaLabel: "Refresh customer receipts",
      }}
      exportAction={{
        exporting: exportingCsv,
        disabled: loading || exportingCsv,
        onClick: () => void handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter receipts by type",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      beforeContent={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setUnallocatedOnly((prev) => !prev)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
              unallocatedOnly
                ? "border-accent/50 bg-accent/10 text-accent"
                : "border-line bg-surface-2/40 text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            <Wallet className="size-3.5" aria-hidden />
            <span>Has Unallocated Credit (2115)</span>
            <span className="rounded-full bg-surface px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink">
              {unallocatedCount}
            </span>
          </button>
        </div>
      }
      loading={loading}
      loadingMessage="Loading Customer Receipts..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: loading,
      }}
    >
      <ErpTableShell
        isEmpty={receipts.length === 0}
        emptyMessage={
          filter.isFiltered || unallocatedOnly
            ? "No customer receipts match the active filters."
            : "No customer receipts recorded yet."
        }
        head={
          <tr>
            <ErpSortableTableHeader
              label="Receipt No"
              column="number"
              activeKey={filter.sortKey}
              activeDir={filter.sortDir}
              onToggle={filter.toggleSort}
              className="px-4 py-2.5"
            />
            <th className="px-4 py-2.5">Type</th>
            <ErpSortableTableHeader
              label="Customer"
              column="customer"
              activeKey={filter.sortKey}
              activeDir={filter.sortDir}
              onToggle={filter.toggleSort}
              className="px-4 py-2.5"
            />
            <ErpSortableTableHeader
              label="Date & Cash/Bank"
              column="date"
              activeKey={filter.sortKey}
              activeDir={filter.sortDir}
              onToggle={filter.toggleSort}
              className="px-4 py-2.5"
            />
            <ErpSortableTableHeader
              label="Received"
              column="received"
              activeKey={filter.sortKey}
              activeDir={filter.sortDir}
              onToggle={filter.toggleSort}
              align="right"
              className="px-4 py-2.5"
            />
            <th className="px-4 py-2.5 text-right">AR (1120)</th>
            <ErpSortableTableHeader
              label="Credit Left (2115)"
              column="unallocated"
              activeKey={filter.sortKey}
              activeDir={filter.sortDir}
              onToggle={filter.toggleSort}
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
            <td className="whitespace-nowrap px-4 py-3">{receiptTypeBadge(rcpt.receipt_type)}</td>
            <td className="px-4 py-3">
              <Link
                href={`/sales/customers/${rcpt.customer_id}`}
                className="font-medium text-ink hover:text-accent hover:underline"
              >
                {rcpt.customer_name ?? "Customer"}
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                {rcpt.customer_code ? <span className="font-mono">{rcpt.customer_code}</span> : null}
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
                    onSelect: () => void handleDownloadPdf(rcpt),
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
    </ErpListWorkspaceShell>
  );
}

export function CustomerReceiptsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Customer Receipts...">
      <CustomerReceiptsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
