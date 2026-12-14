"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  downloadPurchaseOrderPdf,
  downloadPurchaseOrdersCsv,
  fetchInventoryProducts,
  fetchPurchaseOrders,
  fetchSuppliers,
  type PurchaseOrdersSummaryDto,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import { createPurchaseOrderWorkspaceMutations } from "./purchaseOrdersMutationHandlers";
import {
  buildPoRedirectBanner,
  PO_REDIRECT_KEYS,
  PO_SORT_DEFAULT_DIRS,
  PO_STATUS_LABELS,
  resolvePoCleanHref,
  type PoStatusFilter,
  type PurchaseOrderSortKey,
} from "./purchaseOrdersWorkspaceUtils";

export { PO_STATUS_LABELS, type PoStatusFilter, type PurchaseOrderSortKey };

export function usePurchaseOrdersWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    executeMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildPoRedirectBanner,
      keysToStrip: PO_REDIRECT_KEYS,
      resolveCleanHref: resolvePoCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<PurchaseOrderDto>();
  const cancelTarget = useOverlayTarget<PurchaseOrderDto>();
  const closeTarget = useOverlayTarget<PurchaseOrderDto>();
  const printTarget = useOverlayTarget<PurchaseOrderDto>();
  const emailTarget = useOverlayTarget<PurchaseOrderDto>();
  const whatsappTarget = useOverlayTarget<PurchaseOrderDto>();

  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [summary, setSummary] = useState<PurchaseOrdersSummaryDto | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const filter = useErpServerListFilter(PO_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: PO_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const poRes = await fetchPurchaseOrders({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (poRes.ok && poRes.data) {
        setOrders(poRes.data.data);
        setSummary(poRes.data.summary ?? null);
        setPaginationMeta(poRes.data.pagination ?? null);
        setStatusCounts(poRes.data.status_counts ?? null);
      } else {
        handleApiError(poRes.data, "Failed to load Purchase Orders.");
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
      const [supRes, prodRes] = await Promise.all([
        fetchSuppliers(),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);
  useErpAsyncLoad(loadMasterData);

  const exportCsv = useCallback(
    () =>
      downloadPurchaseOrdersCsv({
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
    fallbackError: "Failed to export Purchase Orders CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } = usePurchasingPdfDownload<PurchaseOrderDto>({
    downloader: (po, filename) => downloadPurchaseOrderPdf(po.id, filename),
    getFilename: (po) => `${po.po_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Purchase Order PDF.",
  });

  const mutations = createPurchaseOrderWorkspaceMutations({
    runMutation,
    executeMutation,
    setNotice: feedback.setNotice,
    reload,
    closeEdit: editTarget.close,
    closeCancel: cancelTarget.close,
    closeClose: closeTarget.close,
    closeEmail: emailTarget.close,
  });

  const tenantName =
    context?.tenant?.legal_name || context?.tenant?.display_name || "JapraERP";

  return {
    feedback,
    redirectBanner,
    orders,
    summary,
    filter,
    suppliers,
    products,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingPdf,
    handleDownloadPdf,
    submitting,
    canMutate,
    tenantName,
    modalError,
    setModalError,
    editTarget,
    cancelTarget,
    closeTarget,
    printTarget,
    emailTarget,
    whatsappTarget,
    ...mutations,
  };
}
