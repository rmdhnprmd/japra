"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  downloadSupplierBillPdf,
  downloadSupplierBillsCsv,
  fetchPurchaseOrders,
  fetchSupplierBills,
  fetchSuppliers,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import { createSupplierBillWorkspaceMutations } from "./supplierBillsMutationHandlers";
import {
  BILL_REDIRECT_KEYS,
  BILL_SORT_DEFAULT_DIRS,
  BILL_STATUS_LABELS,
  buildBillRedirectBanner,
  resolveBillCleanHref,
  type BillStatusFilter,
  type SupplierBillSortKey,
} from "./supplierBillsWorkspaceUtils";

export { BILL_STATUS_LABELS, type BillStatusFilter, type SupplierBillSortKey };

/**
 * Coordinates data loading, filtering, modal state, and mutations for Supplier Bills.
 */
export function useSupplierBillsWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildBillRedirectBanner,
      keysToStrip: BILL_REDIRECT_KEYS,
      resolveCleanHref: resolveBillCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<SupplierBillDto>();
  const cancelTarget = useOverlayTarget<SupplierBillDto>();
  const submitTarget = useOverlayTarget<SupplierBillDto>();
  const printTarget = useOverlayTarget<SupplierBillDto>();

  const [bills, setBills] = useState<SupplierBillDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);

  const filter = useErpServerListFilter<BillStatusFilter, SupplierBillSortKey>(
    BILL_STATUS_LABELS,
    {
      branchKey: branchParam,
      defaultSortDirs: BILL_SORT_DEFAULT_DIRS,
    },
  );
  const { setPaginationMeta, setStatusCounts } = filter;

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadBills = useCallback(
    async (isCurrent: () => boolean) => {
      const billRes = await fetchSupplierBills({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (billRes.ok && billRes.data) {
        setBills(billRes.data.data);
        setPaginationMeta(billRes.data.pagination ?? null);
        setStatusCounts(billRes.data.status_counts ?? null);
      } else {
        handleApiError(billRes.data, "Failed to load Supplier Bills.");
      }
    },
    [
      branchParam,
      filter.statusFilter,
      filter.debouncedSearch,
      filter.page,
      filter.perPage,
      filter.sortKey,
      filter.sortDir,
      setPaginationMeta,
      setStatusCounts,
      handleApiError,
    ],
  );

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [supRes, poRes] = await Promise.all([
        fetchSuppliers(),
        fetchPurchaseOrders({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    },
    [branchParam],
  );

  const { loading, reload } = useErpAsyncLoad(loadBills);
  useErpAsyncLoad(loadMasterData);

  const exportCsv = useCallback(
    () =>
      downloadSupplierBillsCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        sort: filter.sortKey,
        dir: filter.sortDir,
      }),
    [branchParam, filter.statusFilter, filter.debouncedSearch, filter.sortKey, filter.sortDir],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to export Supplier Bills CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } = usePurchasingPdfDownload<SupplierBillDto>({
    downloader: (bill, filename) => downloadSupplierBillPdf(bill.id, filename),
    getFilename: (bill) => `${bill.bill_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Supplier Bill PDF.",
  });

  const mutations = createSupplierBillWorkspaceMutations({
    runMutation,
    reload,
    closeEdit: editTarget.close,
    closeCancel: cancelTarget.close,
    closeSubmit: submitTarget.close,
    getSubmitTarget: () => submitTarget.target,
  });

  return {
    feedback,
    redirectBanner,
    bills,
    filter,
    suppliers,
    orders,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingPdf,
    handleDownloadPdf,
    submitting,
    canMutate,
    modalError,
    setModalError,
    editTarget,
    cancelTarget,
    submitTarget,
    printTarget,
    ...mutations,
  };
}
