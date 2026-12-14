"use client";

import type { CreditNoteDto, CreditNoteStatus } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { useCreditNoteWorkspaceMutations } from "@/components/erp/sales/credit-notes/useCreditNoteWorkspaceMutations";
import {
  downloadCreditNotesCsv,
  fetchCreditNotes,
} from "@/lib/workspace/workspaceClient";

export type CreditNoteStatusFilter = "ALL" | CreditNoteStatus;

const CREDIT_NOTE_STATUS_LABELS: ReadonlyArray<
  StatusLabelOption<CreditNoteStatusFilter>
> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "POSTED", label: "Posted" },
  { key: "REJECTED", label: "Rejected" },
  { key: "CANCELLED", label: "Cancelled" },
];

const REDIRECT_PARAM_KEYS = ["created", "mode"] as const;

const buildRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    submitted: (created) => ({
      kind: "notice",
      text: `Credit Note ${created} created and submitted to Approval Inbox.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Credit Note ${created} saved, but automatic submission failed. Click Submit for Approval in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Credit Note ${created} created.`,
  }),
});

export type CreditNoteSortKey = SalesBaseSortKey | "return";

const CREDIT_NOTE_SORT_DEFAULT_DIRS: Partial<Record<CreditNoteSortKey, ErpSortDir>> = {
  ...SALES_BASE_SORT_DEFAULT_DIRS,
  return: "desc",
};

/**
 * Coordinates data loading, filtering, redirect banners, and mutations for the Credit Notes workspace.
 */
export function useCreditNotesWorkspace() {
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
      buildBanner: buildRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref: () => "/sales/credit-notes",
    },
  });
  const { handleApiError } = feedback;

  const [notes, setNotes] = useState<CreditNoteDto[]>([]);
  const editTarget = useOverlayTarget<CreditNoteDto>();
  const printTarget = useOverlayTarget<CreditNoteDto>();
  const cancelTarget = useOverlayTarget<CreditNoteDto>();
  const filter = useErpServerListFilter(CREDIT_NOTE_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: CREDIT_NOTE_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canCreatePage = canOperationalMutate(context, "sales.create_order");
  const canCreate = canOperationalMutate(
    context,
    "sales.create_order",
    "sales.create_invoice",
  );
  const canPost = canOperationalMutate(
    context,
    "sales.verify_ar",
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const cnRes = await fetchCreditNotes({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (cnRes.ok && cnRes.data) {
        setNotes(cnRes.data.data);
        setPaginationMeta(cnRes.data.pagination ?? null);
        setStatusCounts(cnRes.data.status_counts ?? null);
      } else {
        handleApiError(cnRes.data, "Failed to load Credit Notes.");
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
      downloadCreditNotesCsv({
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
    fallbackError: "Failed to export Credit Notes CSV.",
  });

  const {
    downloadingId,
    handleUpdateDraft,
    handleSubmitCn,
    handleCancelDraft,
    handlePostReversal,
    handleDownloadPdf,
  } = useCreditNoteWorkspaceMutations({
    runMutation,
    feedback,
    reload,
    closeCancelTarget: cancelTarget.close,
  });

  return {
    feedback,
    redirectBanner,
    notes,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    canCreatePage,
    canCreate,
    canPost,
    modalError,
    setModalError,
    editTarget,
    printTarget,
    cancelTarget,
    downloadingId,
    filter,
    handleUpdateDraft,
    handleSubmitCn,
    handleCancelDraft,
    handlePostReversal,
    handleDownloadPdf,
  };
}
