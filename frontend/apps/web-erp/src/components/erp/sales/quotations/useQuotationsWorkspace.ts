"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  downloadSalesQuotationsCsv,
  downloadSalesQuotationPdf,
  fetchSalesQuotations,
} from "@/lib/workspace/workspaceClient";
import {
  buildQuotationRedirectBanner,
  QUOTATION_REDIRECT_KEYS,
  QUOTATION_STATUS_LABELS,
  resolveQuotationCleanHref,
  type QuotationStatusFilter,
} from "./quotationsWorkspaceUtils";
import { useQuotationWorkspaceMutations } from "./useQuotationWorkspaceMutations";

export { QUOTATION_STATUS_LABELS, type QuotationStatusFilter };

export type QuotationSortKey = SalesBaseSortKey | "valid_until";

const QUOTATION_SORT_DEFAULT_DIRS: Partial<Record<QuotationSortKey, ErpSortDir>> = {
  ...SALES_BASE_SORT_DEFAULT_DIRS,
  valid_until: "asc",
};

/**
 * Coordinates data loading, filtering, modal state, and mutations for the Sales Quotations workspace.
 */
export function useQuotationsWorkspace() {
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
      buildBanner: buildQuotationRedirectBanner,
      keysToStrip: QUOTATION_REDIRECT_KEYS,
      resolveCleanHref: resolveQuotationCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const printTarget = useOverlayTarget<SalesQuotationDto>();
  const editTarget = useOverlayTarget<SalesQuotationDto>();
  const cancelTarget = useOverlayTarget<SalesQuotationDto>();
  const rejectTarget = useOverlayTarget<SalesQuotationDto>();
  const emailTarget = useOverlayTarget<SalesQuotationDto>();
  const whatsappTarget = useOverlayTarget<SalesQuotationDto>();

  const [quotations, setQuotations] = useState<SalesQuotationDto[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filter = useErpServerListFilter(QUOTATION_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: QUOTATION_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canMutate = canOperationalMutate(context, "sales.create_order");
  const tenantName =
    context?.tenant?.legal_name || context?.tenant?.display_name || "JapraERP";

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const sqRes = await fetchSalesQuotations({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (sqRes.ok && sqRes.data) {
        setQuotations(sqRes.data.data);
        setPaginationMeta(sqRes.data.pagination ?? null);
        setStatusCounts(sqRes.data.status_counts ?? null);
      } else {
        handleApiError(sqRes.data, "Failed to load quotations.");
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
      downloadSalesQuotationsCsv({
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
    fallbackError: "Failed to export Sales Quotations CSV.",
  });

  const mutations = useQuotationWorkspaceMutations({
    runMutation,
    executeMutation,
    setNotice: feedback.setNotice,
    closeEdit: () => editTarget.close(),
    closeCancel: () => cancelTarget.close(),
    closeReject: () => rejectTarget.close(),
    closeEmail: () => emailTarget.close(),
    reload,
  });

  async function handleDownloadPdf(sq: SalesQuotationDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(sq.id);
    try {
      const res = await downloadSalesQuotationPdf(sq.id, `${sq.quotation_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download Sales Quotation PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    feedback,
    redirectBanner,
    quotations,
    filter,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    canMutate,
    tenantName,
    modalError,
    setModalError,
    downloadingId,
    handleDownloadPdf,
    printTarget,
    editTarget,
    cancelTarget,
    rejectTarget,
    emailTarget,
    whatsappTarget,
    ...mutations,
  };
}
