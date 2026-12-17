"use client";

import type { StockAdjustmentDto, StockAdjustmentReasonCode } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import {
  paginateClientItems,
  useErpPagination,
} from "@/components/erp/shared/hooks/useErpPagination";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelStockAdjustment,
  downloadStockAdjustmentPdf,
  downloadStockAdjustmentsCsv,
  fetchStockAdjustments,
  submitStockAdjustment,
} from "@/lib/workspace/workspaceClient";
import {
  ADJUSTMENT_STATUS_TABS,
  type AdjustmentStatusFilter,
  matchesAdjustmentSearch,
  matchesAdjustmentStatus,
} from "./adjustmentUtils";

export function useAdjustmentsWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [adjustments, setAdjustments] = useState<StockAdjustmentDto[]>([]);
  const [reasonFilter, setReasonFilter] = useState<
    StockAdjustmentReasonCode | "ALL"
  >("ALL");

  const printTarget = useOverlayTarget<StockAdjustmentDto>();
  const { downloadingPdf, handleDownloadPdf } =
    useErpPdfDownload<StockAdjustmentDto>({
      downloader: (doc, filename) =>
        downloadStockAdjustmentPdf(doc.id, filename),
      getFilename: (doc) => `${doc.adjustment_number}.pdf`,
      onError: feedback.setErrorMessage,
      fallbackError: "Failed to download Stock Adjustment PDF.",
    });

  const canMutate =
    canOperationalMutate(context, "inventory.stock_opname") ||
    canOperationalMutate(context, "inventory.manage_products");
  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchStockAdjustments({
        branch_id: branchParam,
        reason_code: reasonFilter,
        per_page: 100,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setAdjustments(res.data.data);
      } else {
        handleApiError(res.data, "Failed to load stock adjustments.");
      }
    },
    [branchParam, reasonFilter, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const filter = useErpListFilter(
    adjustments,
    ADJUSTMENT_STATUS_TABS,
    matchesAdjustmentSearch,
    { matchesStatus: matchesAdjustmentStatus },
  );

  const pagination = useErpPagination({ defaultPerPage: 10 });
  const { resetPage } = pagination;

  const handleSearchChange = useCallback(
    (value: string) => {
      resetPage();
      filter.setSearch(value);
    },
    [filter, resetPage],
  );

  const handleStatusChange = useCallback(
    (status: AdjustmentStatusFilter) => {
      resetPage();
      filter.setStatusFilter(status);
    },
    [filter, resetPage],
  );

  const handleReasonChange = useCallback(
    (value: StockAdjustmentReasonCode | "ALL") => {
      resetPage();
      setReasonFilter(value);
    },
    [resetPage],
  );

  const exportCsv = useCallback(
    () =>
      downloadStockAdjustmentsCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        reason_code: reasonFilter,
        q: filter.search.trim() || undefined,
      }),
    [branchParam, filter.search, filter.statusFilter, reasonFilter],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Stock Adjustments CSV.",
  });

  const { pagedItems, paginationMeta } = useMemo(
    () =>
      paginateClientItems(
        filter.filteredItems,
        pagination.page,
        pagination.perPage,
      ),
    [filter.filteredItems, pagination.page, pagination.perPage],
  );

  const paginationProps: ErpTablePaginationProps | undefined = paginationMeta
    ? {
        pagination: paginationMeta,
        onPageChange: pagination.setPage,
        onPerPageChange: pagination.setPerPage,
        itemLabel: "adjustments",
      }
    : undefined;

  const handleSubmitDraft = useCallback(
    async (adj: StockAdjustmentDto) => {
      await runMutation(() => submitStockAdjustment(adj.id), {
        successNotice: `Stock adjustment ${adj.adjustment_number} submitted for approval.`,
        errorFallback: "Failed to submit stock adjustment.",
        onSuccess: reload,
      });
    },
    [reload, runMutation],
  );

  const handleCancelDraft = useCallback(
    async (adj: StockAdjustmentDto) => {
      await runMutation(() => cancelStockAdjustment(adj.id), {
        successNotice: `Stock adjustment ${adj.adjustment_number} cancelled.`,
        errorFallback: "Failed to cancel stock adjustment.",
        onSuccess: reload,
      });
    },
    [reload, runMutation],
  );

  return {
    feedback,
    loading,
    reload,
    submitting,
    canMutate,
    tenantTimezone,
    filter,
    reasonFilter,
    pagedItems,
    paginationProps,
    exportingCsv,
    downloadingPdf,
    printTarget,
    handleSearchChange,
    handleStatusChange,
    handleReasonChange,
    handleExportCsv,
    handleDownloadPdf,
    handleSubmitDraft,
    handleCancelDraft,
  };
}
