"use client";

import type { SalesOrderDto, SalesOrderStatus } from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadSalesOrderPdf,
  downloadSalesOrdersCsv,
  fetchSalesOrders,
} from "@/lib/workspace/workspaceClient";
import { useSalesOrderWorkspaceMutations } from "./useSalesOrderWorkspaceMutations";

export type SalesOrderStatusFilter = "ALL" | SalesOrderStatus;

const SALES_ORDER_STATUS_LABELS: ReadonlyArray<StatusLabelOption<SalesOrderStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PARTIALLY_DELIVERED", label: "Partially Delivered" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "INVOICED", label: "Invoiced" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "CANCELLED", label: "Cancelled" },
];

const SALES_ORDER_REDIRECT_KEYS = ["created", "mode", "so_id"] as const;

const buildSalesOrderRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    confirmed: (created) => ({
      kind: "notice",
      text: `Cash Sales Order ${created} created, confirmed immediately, and stock committed.`,
    }),
    pending_approval: (created) => ({
      kind: "notice",
      text: `Sales Order ${created} created, committed stock reserved, and submitted to Approval Inbox.`,
    }),
    credit_exceeded: (created) => ({
      kind: "error",
      text: `Draft Sales Order ${created} saved, but projected AR exceeds customer credit limit. Use Escalate Credit Override below if needed.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Sales Order ${created} saved, but automatic submission failed. Click Submit Order in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Sales Order ${created} created.`,
  }),
});

export type SalesOrderSortKey = SalesBaseSortKey;

/**
 * Coordinates data loading, filtering, redirect banners, and submission mutations
 * for the Sales Orders workspace.
 */
export function useSalesOrdersWorkspace() {
  const searchParams = useSearchParams();
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildSalesOrderRedirectBanner,
      keysToStrip: SALES_ORDER_REDIRECT_KEYS,
      resolveCleanHref: () => "/sales/orders",
    },
  });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<SalesOrderDto>();
  const cancelTarget = useOverlayTarget<SalesOrderDto>();
  const printTarget = useOverlayTarget<SalesOrderDto>();
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [overridePendingSoId, setOverridePendingSoId] = useState<string | null>(
    () => searchParams.get("so_id"),
  );

  const filter = useErpServerListFilter(SALES_ORDER_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: SALES_BASE_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;
  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const soRes = await fetchSalesOrders({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (soRes.ok && soRes.data) {
        setOrders(soRes.data.data);
        setPaginationMeta(soRes.data.pagination ?? null);
        setStatusCounts(soRes.data.status_counts ?? null);
      } else {
        handleApiError(soRes.data, "Failed to load Sales Orders.");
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

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () =>
      downloadSalesOrdersCsv({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        sort: filter.sortKey,
        dir: filter.sortDir,
      }),
    [
      branchParam,
      filter.statusFilter,
      filter.debouncedSearch,
      filter.sortKey,
      filter.sortDir,
    ],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to export Sales Orders CSV.",
  });

  async function handleDownloadPdf(so: SalesOrderDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(so.id);
    try {
      const res = await downloadSalesOrderPdf(so.id, `${so.so_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download Sales Order PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  const canDispatch = canOperationalMutate(context, "inventory.dispatch_outbound");
  const canCreateInvoice = canOperationalMutate(context, "sales.create_invoice");
  const canVerifyAr = canOperationalMutate(context, "sales.verify_ar");

  const {
    handleUpdateDraft,
    handleCancelDraft,
    handleSubmitOrder,
  } = useSalesOrderWorkspaceMutations({
    feedback,
    runMutation,
    clearRedirectBanner,
    reload,
    closeEditTarget: editTarget.close,
    closeCancelTarget: cancelTarget.close,
    overridePendingSoId,
    setOverridePendingSoId,
  });

  return {
    feedback,
    redirectBanner,
    orders,
    filter,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingId,
    handleDownloadPdf,
    submitting,
    canMutate,
    canDispatch,
    canCreateInvoice,
    canVerifyAr,
    modalError,
    setModalError,
    editTarget,
    cancelTarget,
    printTarget,
    overridePendingSoId,
    handleUpdateDraft,
    handleCancelDraft,
    handleSubmitOrder,
  };
}
