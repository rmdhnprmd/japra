"use client";

import type { BranchTransferDto, PaginationMetaDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  dispatchBranchTransfer,
  downloadBranchTransferPdf,
  downloadBranchTransfersCsv,
  fetchBranchTransfers,
  receiveBranchTransfer,
} from "@/lib/workspace/workspaceClient";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import {
  matchesTransferSearch,
  matchesTransferStatusFilter,
  sortTransfers,
  TRANSFER_SORT_DEFAULT_DIRS,
  TRANSFER_STATUS_TABS,
  type TransferSortKey,
  type TransferStatusFilter,
} from "./transferUtils";

export type { TransferStatusFilter };

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/inventory/transfers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Branch Transfer ${created} created.`,
);

export function useTransfersWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildRedirectBanner,
      keysToStrip: REDIRECT_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [transfers, setTransfers] = useState<BranchTransferDto[]>([]);

  const filter = useErpListFilter(transfers, TRANSFER_STATUS_TABS, matchesTransferSearch, {
    matchesStatus: matchesTransferStatusFilter,
  });

  const pagination = useErpPagination({ defaultPerPage: 10 });
  const { resetPage } = pagination;

  const sort = useErpSort<TransferSortKey>({
    defaultKey: "created_at",
    defaultDir: "desc",
    defaultDirs: TRANSFER_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const canMutate = canOperationalMutate(context, "inventory.branch_transfer");
  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const trfRes = await fetchBranchTransfers(branchParam);
      if (!isCurrent()) return;
      if (trfRes.ok && trfRes.data) {
        setTransfers(trfRes.data.data);
      } else {
        handleApiError(trfRes.data, "Failed to load branch transfers.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadBranchTransfersCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.search.trim() || undefined,
      }),
    [branchParam, filter.search, filter.statusFilter],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Branch Transfers CSV.",
  });

  const printTarget = useOverlayTarget<BranchTransferDto>();
  const { downloadingPdf, handleDownloadPdf } = useErpPdfDownload<BranchTransferDto>({
    downloader: (doc, filename) => downloadBranchTransferPdf(doc.id, filename),
    getFilename: (doc) => `${doc.transfer_number}.pdf`,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to download Branch Transfer PDF.",
  });

  const handleSearchChange = useCallback(
    (value: string) => {
      clearRedirectBanner();
      resetPage();
      filter.setSearch(value);
    },
    [clearRedirectBanner, filter, resetPage],
  );

  const handleStatusChange = useCallback(
    (status: TransferStatusFilter) => {
      resetPage();
      filter.setStatusFilter(status);
    },
    [filter, resetPage],
  );

  const sortedItems = useMemo(
    () => sortTransfers(filter.filteredItems, sort.sortKey, sort.sortDir),
    [filter.filteredItems, sort.sortDir, sort.sortKey],
  );

  const { pagedTransfers, paginationMeta } = useMemo(() => {
    const total = sortedItems.length;
    if (total === 0) {
      return {
        pagedTransfers: [] as BranchTransferDto[],
        paginationMeta: null as PaginationMetaDto | null,
      };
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
    return { pagedTransfers: slice, paginationMeta: meta };
  }, [pagination.page, pagination.perPage, sortedItems]);

  const paginationProps = useMemo<ErpTablePaginationProps | undefined>(() => {
    if (!paginationMeta) return undefined;
    return {
      pagination: paginationMeta,
      onPageChange: pagination.setPage,
      onPerPageChange: pagination.setPerPage,
      perPageOptions: [10, 20, 50],
      itemLabel: "transfers",
      disabled: loading || submitting,
    };
  }, [loading, pagination.setPage, pagination.setPerPage, paginationMeta, submitting]);

  async function handleDispatch(transferId: string) {
    clearRedirectBanner();
    await runMutation(() => dispatchBranchTransfer(transferId), {
      errorFallback: "Failed to dispatch transfer.",
      successNotice: "Transfer dispatched and Due From clearing GL posted.",
      onSuccess: () => reload(),
    });
  }

  async function handleReceive(
    transferId: string,
    payload: Parameters<typeof receiveBranchTransfer>[1],
  ): Promise<boolean> {
    clearRedirectBanner();
    return runMutation(() => receiveBranchTransfer(transferId, payload), {
      errorFallback: "Failed to receive transfer.",
      successNotice: "Transfer received and Due To clearing GL posted.",
      onSuccess: () => reload(),
    });
  }

  return {
    feedback,
    redirectBanner,
    clearRedirectBanner,
    filter,
    sort,
    loading,
    reload,
    submitting,
    exportingCsv,
    handleExportCsv,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    canMutate,
    tenantTimezone,
    pagedTransfers,
    paginationProps,
    handleSearchChange,
    handleStatusChange,
    currentUserId: context?.user.id ?? null,
    currentBranchId: context?.user.branch_id ?? null,
    isTenantAdmin: Boolean(context?.user.is_tenant_admin),
    handleDispatch,
    handleReceive,
  };
}
