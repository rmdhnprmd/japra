"use client";

import type { PaginationMetaDto, StockOpnameDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelStockOpname,
  downloadStockOpnamePdf,
  downloadStockOpnamesCsv,
  fetchStockOpnames,
  startStockOpname,
  submitStockOpname,
} from "@/lib/workspace/workspaceClient";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import {
  matchesOpnameSearch,
  matchesOpnameStatusFilter,
  OPNAME_SORT_DEFAULT_DIRS,
  OPNAME_STATUS_TABS,
  type OpnameSortKey,
  type OpnameStatusFilter,
  sortOpnames,
} from "./opnameUtils";

export function useOpnamesWorkspace() {
  const router = useRouter();
  const { context, branchParam, feedback, submitting, executeMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [opnames, setOpnames] = useState<StockOpnameDto[]>([]);
  const [startModalOpen, setStartModalOpen] = useState(false);

  const submitTarget = useOverlayTarget<StockOpnameDto>();
  const cancelTarget = useOverlayTarget<StockOpnameDto>();
  const printTarget = useOverlayTarget<StockOpnameDto>();
  const { downloadingPdf, handleDownloadPdf } = useErpPdfDownload<StockOpnameDto>({
    downloader: (doc, filename) => downloadStockOpnamePdf(doc.id, filename),
    getFilename: (doc) => `${doc.opname_number}.pdf`,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to download Stock Opname PDF.",
  });

  const canMutate = canOperationalMutate(context, "inventory.stock_opname");
  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const opRes = await fetchStockOpnames(branchParam);
      if (!isCurrent()) return;
      if (opRes.ok && opRes.data) setOpnames(opRes.data.data);
      else handleApiError(opRes.data, "Failed to load stock opnames.");
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const filter = useErpListFilter(opnames, OPNAME_STATUS_TABS, matchesOpnameSearch, {
    matchesStatus: matchesOpnameStatusFilter,
  });

  const exportCsv = useCallback(
    () =>
      downloadStockOpnamesCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.search.trim() || undefined,
      }),
    [branchParam, filter.search, filter.statusFilter],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Stock Opnames CSV.",
  });

  const pagination = useErpPagination({ defaultPerPage: 10 });
  const { resetPage } = pagination;

  const sort = useErpSort<OpnameSortKey>({
    defaultKey: "started_at",
    defaultDir: "desc",
    defaultDirs: OPNAME_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const handleSearchChange = useCallback(
    (value: string) => {
      resetPage();
      filter.setSearch(value);
    },
    [filter, resetPage],
  );

  const handleStatusChange = useCallback(
    (status: OpnameStatusFilter) => {
      resetPage();
      filter.setStatusFilter(status);
    },
    [filter, resetPage],
  );

  const sortedItems = useMemo(
    () => sortOpnames(filter.filteredItems, sort.sortKey, sort.sortDir),
    [filter.filteredItems, sort.sortDir, sort.sortKey],
  );

  const { pagedOpnames, paginationMeta } = useMemo(() => {
    const total = sortedItems.length;
    if (total === 0) {
      return { pagedOpnames: [] as StockOpnameDto[], paginationMeta: null as PaginationMetaDto | null };
    }
    const lastPage = Math.max(1, Math.ceil(total / pagination.perPage));
    const currentPage = Math.min(pagination.page, lastPage);
    const offset = (currentPage - 1) * pagination.perPage;
    const slice = sortedItems.slice(offset, offset + pagination.perPage);
    const meta: PaginationMetaDto = {
      total,
      per_page: pagination.perPage,
      current_page: currentPage,
      last_page: lastPage,
      from: offset + 1,
      to: offset + slice.length,
      has_more: currentPage < lastPage,
    };
    return { pagedOpnames: slice, paginationMeta: meta };
  }, [pagination.page, pagination.perPage, sortedItems]);

  const paginationProps = useMemo<ErpTablePaginationProps | undefined>(() => {
    if (!paginationMeta) return undefined;
    return {
      pagination: paginationMeta,
      onPageChange: pagination.setPage,
      onPerPageChange: pagination.setPerPage,
      perPageOptions: [10, 20, 50],
      itemLabel: "sessions",
      disabled: loading || submitting,
    };
  }, [loading, pagination.setPage, pagination.setPerPage, paginationMeta, submitting]);

  const handleStart = useCallback(
    async (notes: string): Promise<boolean> => {
      const res = await executeMutation(
        () => startStockOpname({ branch_id: branchParam, notes: notes || undefined }),
        {
          errorFallback: "Failed to start stock opname.",
          onSuccess: async (mutationRes) => {
            const createdId = mutationRes.data?.data?.id ?? null;
            const createdNumber = mutationRes.data?.data?.opname_number;
            feedback.setNotice(
              createdNumber
                ? `Stock Opname ${createdNumber} started.`
                : "Stock Opname session started.",
            );
            setStartModalOpen(false);
            if (createdId) {
              router.push(`/inventory/opnames/${createdId}`);
              return;
            }
            await reload();
          },
        },
      );
      return res !== null;
    },
    [branchParam, executeMutation, feedback, reload, router],
  );

  const handleConfirmSubmit = useCallback(
    async (opnameId: string): Promise<boolean> => {
      const res = await executeMutation(() => submitStockOpname(opnameId), {
        errorFallback: "Failed to submit opname.",
        onSuccess: async () => {
          feedback.setNotice("Stock Opname submitted to Approval Inbox.");
          submitTarget.close();
          await reload();
        },
      });
      return res !== null;
    },
    [executeMutation, feedback, reload, submitTarget],
  );

  const handleConfirmCancel = useCallback(
    async (opnameId: string): Promise<boolean> => {
      const res = await executeMutation(() => cancelStockOpname(opnameId), {
        errorFallback: "Failed to cancel stock opname.",
        onSuccess: async (mutationRes) => {
          const cancelledNumber = mutationRes.data?.data?.opname_number;
          feedback.setNotice(
            cancelledNumber
              ? `Stock Opname ${cancelledNumber} cancelled.`
              : "Stock Opname session cancelled.",
          );
          cancelTarget.close();
          await reload();
        },
      });
      return res !== null;
    },
    [cancelTarget, executeMutation, feedback, reload],
  );

  return {
    feedback,
    loading,
    reload,
    submitting,
    exportingCsv,
    handleExportCsv,
    canMutate,
    branchParam,
    tenantTimezone,
    pagedOpnames,
    filter,
    sort,
    paginationProps,
    handleSearchChange,
    handleStatusChange,
    startModalOpen,
    setStartModalOpen,
    submitTarget,
    cancelTarget,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    handleStart,
    handleConfirmSubmit,
    handleConfirmCancel,
  };
}
