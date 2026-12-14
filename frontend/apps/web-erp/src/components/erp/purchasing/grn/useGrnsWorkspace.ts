"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadGrnPdf,
  downloadGrnsCsv,
  fetchGrns,
  reverseGrn,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import type { GrnSortKey } from "./GrnsTable";

export type GrnStatusFilter = "ALL" | "POSTED" | "REVERSED";

export const GRN_STATUS_LABELS: ReadonlyArray<StatusLabelOption<GrnStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "POSTED", label: "Posted" },
  { key: "REVERSED", label: "Reversed" },
];

export const GRN_SORT_DEFAULT_DIRS: Partial<Record<GrnSortKey, ErpSortDir>> = {
  number: "desc",
  supplier: "asc",
  receiver: "asc",
  total: "desc",
  status: "asc",
};

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/purchasing/grn";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `GRN ${created} recorded — PSAK 202 Moving Average stock and GL journal updated.`,
);

export function useGrnsWorkspace() {
  const { context, branchParam, feedback, mutation, redirectBanner } =
    useErpWorkspaceWithRedirect({
      mutation: { errorTarget: "local" },
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = mutation;

  const reverseTarget = useOverlayTarget<GoodsReceivedNoteDto>();
  const printTarget = useOverlayTarget<GoodsReceivedNoteDto>();
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);

  const filter = useErpServerListFilter<GrnStatusFilter, GrnSortKey>(GRN_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: GRN_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canMutate = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );
  const canCreateBill = canOperationalMutate(context, "purchasing.create_po");

  const loadGrns = useCallback(
    async (isCurrent: () => boolean) => {
      const grnRes = await fetchGrns({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (grnRes.ok && grnRes.data) {
        setGrns(grnRes.data.data);
        setPaginationMeta(grnRes.data.pagination ?? null);
        setStatusCounts(grnRes.data.status_counts ?? null);
      } else {
        handleApiError(grnRes.data, "Failed to load GRN records.");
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

  const { loading, reload } = useErpAsyncLoad(loadGrns);

  const exportCsv = useCallback(
    () =>
      downloadGrnsCsv({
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
    fallbackError: "Failed to export GRNs CSV.",
  });

  const { downloadingPdf, handleDownloadPdf } = usePurchasingPdfDownload<GoodsReceivedNoteDto>({
    downloader: (grn, filename) => downloadGrnPdf(grn.id, filename),
    getFilename: (grn) => `${grn.grn_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Goods Received Note PDF.",
  });

  async function handleReverse(grnId: string, reason: string): Promise<boolean> {
    return runMutation(() => reverseGrn(grnId, { reason }), {
      errorFallback: "Failed to reverse GRN.",
      onSuccess: async (res) => {
        const grnNumber = res.data?.data.grn_number ?? reverseTarget.target?.grn_number ?? "GRN";
        const jeNo = res.data?.reversal_journal_number;
        reverseTarget.close();
        feedback.setNotice(
          jeNo
            ? `${grnNumber} reversed (reversal journal ${jeNo} posted; stock and remaining PO quantities updated).`
            : `${grnNumber} reversed.`,
        );
        await reload();
      },
    });
  }

  return {
    feedback,
    redirectBanner,
    grns,
    filter,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    downloadingPdf,
    handleDownloadPdf,
    submitting,
    canMutate,
    canCreateBill,
    modalError,
    setModalError,
    reverseTarget,
    printTarget,
    handleReverse,
  };
}
