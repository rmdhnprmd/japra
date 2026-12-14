"use client";

import type {
  PurchaseRequisitionDto,
  PurchaseRequisitionIndexSummaryDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadPurchaseRequisitionPdf,
  downloadPurchaseRequisitionsCsv,
  fetchPurchaseRequisitions,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import { PR_STATUS_TAB_LABELS, type PrTabFilter } from "./prUtils";

export function useRequisitionsWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

  const [requisitions, setRequisitions] = useState<PurchaseRequisitionDto[]>([]);
  const [summary, setSummary] = useState<PurchaseRequisitionIndexSummaryDto | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const printTarget = useOverlayTarget<PurchaseRequisitionDto>();

  const filter = useErpServerListFilter<PrTabFilter>(PR_STATUS_TAB_LABELS, {
    branchKey: branchParam,
  });
  const {
    statusFilter,
    debouncedSearch,
    page,
    perPage,
    setPaginationMeta,
    setStatusCounts,
    resetPage,
  } = filter;

  const canCreate = canOperationalMutate(context, "purchasing.create_po");

  const handlePriorityChange = useCallback(
    (next: string) => {
      setPriorityFilter(next);
      resetPage();
    },
    [resetPage],
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchPurchaseRequisitions({
        branch_id: branchParam,
        status: statusFilter,
        priority: priorityFilter,
        q: debouncedSearch,
        page,
        per_page: perPage,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setRequisitions(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setStatusCounts(res.data.status_counts ?? null);
        setSummary(res.data.summary ?? null);
      } else {
        handleApiError(res.data, "Failed to load Purchase Requisitions.");
      }
    },
    [
      branchParam,
      statusFilter,
      priorityFilter,
      debouncedSearch,
      page,
      perPage,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadPurchaseRequisitionsCsv({
        branch_id: branchParam,
        status: statusFilter,
        priority: priorityFilter,
        q: debouncedSearch,
      }),
    [branchParam, statusFilter, priorityFilter, debouncedSearch],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: setErrorMessage,
    fallbackError: "Failed to export Purchase Requisitions CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<PurchaseRequisitionDto>({
      downloader: (doc, filename) => downloadPurchaseRequisitionPdf(doc.id, filename),
      getFilename: (doc) => `${doc.pr_number}.pdf`,
      onError: setErrorMessage,
      fallbackError: "Failed to download Purchase Requisition PDF.",
    });

  return {
    feedback,
    requisitions,
    summary,
    priorityFilter,
    setPriorityFilter: handlePriorityChange,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingPdf,
    handleDownloadPdf,
    canCreate,
    printTarget,
    filter,
  };
}
