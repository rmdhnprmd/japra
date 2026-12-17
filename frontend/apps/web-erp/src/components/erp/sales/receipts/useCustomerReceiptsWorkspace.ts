"use client";

import type { CustomerReceiptDto, CustomerReceiptType } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadCustomerReceiptPdf,
  downloadCustomerReceiptsCsv,
  fetchCustomerReceipts,
} from "@/lib/workspace/workspaceClient";

export type ReceiptFilterTab = "ALL" | CustomerReceiptType;
export type ReceiptSortKey = "number" | "date" | "customer" | "received" | "unallocated";

export const RECEIPT_TYPE_TABS: ReadonlyArray<StatusLabelOption<ReceiptFilterTab>> = [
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

export function useCustomerReceiptsWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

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
    onError: setErrorMessage,
    fallbackError: "Failed to export Customer Receipts CSV.",
  });

  async function handleDownloadPdf(rcpt: CustomerReceiptDto) {
    setErrorMessage(null);
    setDownloadingId(rcpt.id);
    try {
      const res = await downloadCustomerReceiptPdf(rcpt.id, `${rcpt.receipt_number}.pdf`);
      if (!res.ok) {
        setErrorMessage(res.error ?? "Failed to download Customer Receipt PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    feedback,
    receipts,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingId,
    handleDownloadPdf,
    canCreateReceipt,
    unallocatedOnly,
    setUnallocatedOnly,
    unallocatedCount,
    filter,
  };
}
