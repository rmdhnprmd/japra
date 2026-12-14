"use client";

import type { CustomerDto, PaginationMetaDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  CUSTOMER_SORT_DEFAULT_DIRS,
  type CustomerSortKey,
} from "@/components/erp/sales/customers/CustomersTable";
import { useCustomerWorkspaceMutations } from "@/components/erp/sales/customers/useCustomerWorkspaceMutations";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { ErpRecordStatusFilter } from "@/components/erp/shared/ui/ErpRecordStatusTabs";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadCustomersCsv,
  fetchCustomers,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["created"] as const;
const resolveCleanHref = () => "/sales/customers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Customer ${created} registered and added to directory.`,
);

export function useCustomersWorkspace() {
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
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [paginationMeta, setPaginationMeta] = useState<PaginationMetaDto | null>(null);
  const [deletedCount, setDeletedCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<ErpRecordStatusFilter>("active");
  const [search, setSearchState] = useState("");
  const editTarget = useOverlayTarget<CustomerDto>();
  const limitTarget = useOverlayTarget<CustomerDto>();
  const deleteTarget = useOverlayTarget<CustomerDto>();
  const debouncedSearch = useDebouncedValue(search, 300);
  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination();
  const { sortKey, sortDir, toggleSort } = useErpSort<CustomerSortKey>({
    defaultKey: "name",
    defaultDir: "asc",
    defaultDirs: CUSTOMER_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const setSearch = useCallback(
    (next: string) => {
      setSearchState(next);
      resetPage();
    },
    [resetPage],
  );

  const handleStatusChange = useCallback(
    (next: ErpRecordStatusFilter) => {
      setStatusFilter(next);
      resetPage();
    },
    [resetPage],
  );

  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCustomers({
        q: debouncedSearch.trim() || undefined,
        status: statusFilter,
        page,
        per_page: perPage,
        sort: sortKey,
        dir: sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setCustomers(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setDeletedCount(res.data.deleted_count ?? 0);
      } else {
        handleApiError(res.data, "Failed to load customers.");
      }
    },
    [debouncedSearch, statusFilter, page, perPage, sortKey, sortDir, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadCustomersCsv({
        q: debouncedSearch.trim() || undefined,
        status: statusFilter,
        sort: sortKey,
        dir: sortDir,
      }),
    [debouncedSearch, statusFilter, sortKey, sortDir],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to export Customers CSV.",
  });

  const mutations = useCustomerWorkspaceMutations({
    branchParam,
    feedback,
    runMutation,
    clearRedirectBanner,
    reload,
    deleteTarget,
  });

  return {
    customers,
    paginationMeta,
    deletedCount,
    statusFilter,
    search,
    debouncedSearch,
    page,
    perPage,
    setPage,
    setPerPage,
    sortKey,
    sortDir,
    toggleSort,
    setSearch,
    handleStatusChange,
    canMutate,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    feedback,
    redirectBanner,
    editTarget,
    limitTarget,
    deleteTarget,
    ...mutations,
  };
}
