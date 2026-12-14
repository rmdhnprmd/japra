"use client";

import type { PurchaseRfqDto, PurchaseRfqIndexSummaryDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadPurchaseRfqPdf,
  downloadPurchaseRfqsCsv,
  fetchPurchaseRfqs,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import { RFQ_STATUS_TAB_LABELS, type RfqTabFilter } from "./rfqUtils";

export function useRfqsWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

  const [rfqs, setRfqs] = useState<PurchaseRfqDto[]>([]);
  const [summary, setSummary] = useState<PurchaseRfqIndexSummaryDto | null>(null);
  const printTarget = useOverlayTarget<PurchaseRfqDto>();

  const filter = useErpServerListFilter<RfqTabFilter>(RFQ_STATUS_TAB_LABELS, {
    branchKey: branchParam,
  });
  const {
    statusFilter,
    debouncedSearch,
    page,
    perPage,
    setPaginationMeta,
    setStatusCounts,
  } = filter;

  const canCreate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchPurchaseRfqs({
        branch_id: branchParam,
        status: statusFilter,
        q: debouncedSearch,
        page,
        per_page: perPage,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setRfqs(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setStatusCounts(res.data.status_counts ?? null);
        setSummary(res.data.summary ?? null);
      } else {
        handleApiError(res.data, "Failed to load Purchase RFQs.");
      }
    },
    [
      branchParam,
      statusFilter,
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
      downloadPurchaseRfqsCsv({
        branch_id: branchParam,
        status: statusFilter,
        q: debouncedSearch,
      }),
    [branchParam, statusFilter, debouncedSearch],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: setErrorMessage,
    fallbackError: "Failed to export Purchase RFQs CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<PurchaseRfqDto>({
      downloader: (doc, filename) => downloadPurchaseRfqPdf(doc.id, filename),
      getFilename: (doc) => `${doc.rfq_number}.pdf`,
      onError: setErrorMessage,
      fallbackError: "Failed to download Purchase RFQ PDF.",
    });

  return {
    feedback,
    rfqs,
    summary,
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
