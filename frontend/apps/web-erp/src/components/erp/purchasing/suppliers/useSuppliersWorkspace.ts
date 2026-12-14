"use client";

import type { PaginationMetaDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import type { ErpRecordStatusFilter } from "@/components/erp/shared/ui/ErpRecordStatusTabs";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  deleteSupplier,
  downloadSuppliersCsv,
  fetchSuppliers,
  restoreSupplier,
  updateSupplier,
  type UpdateSupplierPayload,
} from "@/lib/workspace/workspaceClient";
import { SUPPLIER_SORT_DEFAULT_DIRS, type SupplierSortKey } from "./SuppliersTable";

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/purchasing/suppliers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Supplier ${created} registered.`,
);

export function useSuppliersWorkspace() {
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

  const editTarget = useOverlayTarget<SupplierDto>();
  const deleteTarget = useOverlayTarget<SupplierDto>();
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [paginationMeta, setPaginationMeta] = useState<PaginationMetaDto | null>(null);
  const [deletedCount, setDeletedCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<ErpRecordStatusFilter>("active");
  const [search, setSearchState] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination();
  const { sortKey, sortDir, toggleSort } = useErpSort<SupplierSortKey>({
    defaultKey: "name",
    defaultDir: "asc",
    defaultDirs: SUPPLIER_SORT_DEFAULT_DIRS,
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

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchSuppliers({
        q: debouncedSearch.trim() || undefined,
        status: statusFilter,
        page,
        per_page: perPage,
        sort: sortKey,
        dir: sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setSuppliers(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setDeletedCount(res.data.deleted_count ?? 0);
      } else {
        handleApiError(res.data, "Failed to load suppliers.");
      }
    },
    [debouncedSearch, statusFilter, page, perPage, sortKey, sortDir, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadSuppliersCsv({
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
    fallbackError: "Failed to export Suppliers CSV.",
  });

  async function handleUpdate(
    supplierId: string,
    payload: UpdateSupplierPayload,
  ): Promise<boolean> {
    return runMutation(
      () => updateSupplier(supplierId, { ...payload, branch_id: branchParam }),
      {
        errorFallback: "Failed to update supplier.",
        onSuccess: async (res) => {
          const supplierCode = res.data?.data.code ?? editTarget.target?.code ?? "";
          feedback.setNotice(
            res.data?.bank_change_submitted
              ? `Supplier ${supplierCode} updated. Bank account change submitted to Approval Inbox.`
              : `Supplier ${supplierCode} updated.`,
          );
          editTarget.close();
          await reload();
        },
      },
    );
  }

  async function handleDelete(supplierId: string): Promise<boolean> {
    const supplierCode = deleteTarget.target?.code ?? "";
    return runMutation(() => deleteSupplier(supplierId, branchParam), {
      errorFallback: "Failed to delete supplier.",
      successNotice: `Supplier ${supplierCode} deleted.`,
      onSuccess: async () => {
        deleteTarget.close();
        await reload();
      },
    });
  }

  async function handleRestore(supplier: SupplierDto): Promise<boolean> {
    clearRedirectBanner();
    return runMutation(() => restoreSupplier(supplier.id, branchParam), {
      errorFallback: "Failed to restore supplier.",
      successNotice: `Supplier ${supplier.code} restored.`,
      onSuccess: async () => {
        await reload();
      },
    });
  }

  return {
    feedback,
    submitting,
    redirectBanner,
    clearRedirectBanner,
    editTarget,
    deleteTarget,
    suppliers,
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
    handleUpdate,
    handleDelete,
    handleRestore,
  };
}
