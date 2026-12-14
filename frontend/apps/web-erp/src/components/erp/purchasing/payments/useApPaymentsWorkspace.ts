"use client";

import type { ApPaymentDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadApPaymentProof,
  downloadApPaymentsCsv,
  downloadApPaymentPdf,
  fetchApPayments,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import type {
  ApPaymentSortKey,
  ApPaymentTabFilter,
} from "./apPaymentUtils";

export const AP_PAYMENT_TAB_LABELS: ReadonlyArray<
  StatusLabelOption<ApPaymentTabFilter>
> = [
  { key: "ALL", label: "All" },
  { key: "BILL_PAYMENT", label: "Bill Payment" },
  { key: "MULTI_BILL", label: "Multi-Bill" },
  { key: "SUPPLIER_DEPOSIT", label: "Supplier Deposit" },
  { key: "UNALLOCATED", label: "Unallocated Credit" },
];

const SORT_DEFAULT_DIRS: Partial<Record<ApPaymentSortKey, ErpSortDir>> = {
  number: "desc",
  date: "desc",
  supplier: "asc",
  paid: "desc",
  unallocated: "desc",
};

export function useApPaymentsWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

  const [payments, setPayments] = useState<ApPaymentDto[]>([]);
  const [downloadingProofId, setDownloadingProofId] = useState<string | null>(
    null,
  );
  const printTarget = useOverlayTarget<ApPaymentDto>();

  const filter = useErpServerListFilter<ApPaymentTabFilter, ApPaymentSortKey>(
    AP_PAYMENT_TAB_LABELS,
    {
      branchKey: branchParam,
      defaultSortDirs: SORT_DEFAULT_DIRS,
    },
  );
  const {
    statusFilter,
    debouncedSearch,
    page,
    perPage,
    sortKey,
    sortDir,
    setPaginationMeta,
    setStatusCounts,
  } = filter;

  const canCreate =
    canOperationalMutate(context, "purchasing.pay_bill") ||
    canOperationalMutate(context, "finance.pay_disbursement") ||
    canOperationalMutate(context, "approvals.approve_level1");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const isUnallocatedTab = statusFilter === "UNALLOCATED";
      const res = await fetchApPayments({
        branch_id: branchParam,
        payment_type: isUnallocatedTab ? undefined : statusFilter,
        unallocated_only: isUnallocatedTab,
        q: debouncedSearch,
        page,
        per_page: perPage,
        sort: sortKey,
        dir: sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setPayments(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        const typeCounts = res.data.type_counts ?? {};
        setStatusCounts({
          ...typeCounts,
          UNALLOCATED: res.data.unallocated_count ?? 0,
        });
      } else {
        handleApiError(res.data, "Failed to load AP Payments.");
      }
    },
    [
      branchParam,
      statusFilter,
      debouncedSearch,
      page,
      perPage,
      sortKey,
      sortDir,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(() => {
    const isUnallocatedTab = statusFilter === "UNALLOCATED";
    return downloadApPaymentsCsv({
      branch_id: branchParam,
      payment_type: isUnallocatedTab ? undefined : statusFilter,
      unallocated_only: isUnallocatedTab,
      q: debouncedSearch,
      sort: sortKey,
      dir: sortDir,
    });
  }, [branchParam, statusFilter, debouncedSearch, sortKey, sortDir]);

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: setErrorMessage,
    fallbackError: "Failed to export AP Payments CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<ApPaymentDto>({
      downloader: (doc, filename) => downloadApPaymentPdf(doc.id, filename),
      getFilename: (doc) => `${doc.payment_number}.pdf`,
      onError: setErrorMessage,
      fallbackError: "Failed to download AP Payment PDF.",
    });

  async function handleDownloadProof(payment: ApPaymentDto) {
    setDownloadingProofId(payment.id);
    try {
      const res = await downloadApPaymentProof(
        payment.id,
        `${payment.payment_number}-proof`,
      );
      if (!res.ok) {
        setErrorMessage(res.error ?? "Failed to download payment proof.");
      }
    } finally {
      setDownloadingProofId(null);
    }
  }

  return {
    feedback,
    payments,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingPdf,
    downloadingProofId,
    handleDownloadPdf,
    handleDownloadProof,
    canCreate,
    printTarget,
    filter,
  };
}
