"use client";

import type { DebitNoteDto, DebitNoteStatus } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  downloadDebitNotesCsv,
  fetchDebitNotes,
} from "@/lib/workspace/workspaceClient";
import { useDebitNoteWorkspaceMutations } from "./useDebitNoteWorkspaceMutations";

export type DebitNoteStatusFilter = "ALL" | DebitNoteStatus;
export type DebitNoteSortKey =
  | "number"
  | "supplier"
  | "creator"
  | "total"
  | "status";

export const DEBIT_NOTE_STATUS_LABELS: ReadonlyArray<
  StatusLabelOption<DebitNoteStatusFilter>
> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "POSTED", label: "Posted" },
  { key: "REJECTED", label: "Rejected" },
  { key: "CANCELLED", label: "Cancelled" },
];

const DEBIT_NOTE_SORT_DEFAULT_DIRS: Partial<
  Record<DebitNoteSortKey, ErpSortDir>
> = {
  number: "desc",
  supplier: "asc",
  creator: "asc",
  total: "desc",
  status: "asc",
};

const REDIRECT_PARAM_KEYS = ["created", "mode"] as const;

const buildRedirectBanner = createModeRedirectBannerBuilder({
  modes: {
    submitted: (created) => ({
      kind: "notice",
      text: `Debit Note ${created} created and submitted to Approval Inbox.`,
    }),
    submit_failed: (created) => ({
      kind: "error",
      text: `Draft Debit Note ${created} saved, but automatic submission failed. Click Submit for Approval in the list below.`,
    }),
  },
  fallback: (created) => ({
    kind: "notice",
    text: `Draft Debit Note ${created} created.`,
  }),
});

export function useDebitNotesWorkspace() {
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
      resolveCleanHref: () => "/purchasing/debit-notes",
    },
  });
  const { handleApiError } = feedback;

  const [notes, setNotes] = useState<DebitNoteDto[]>([]);
  const editTarget = useOverlayTarget<DebitNoteDto>();
  const printTarget = useOverlayTarget<DebitNoteDto>();
  const cancelTarget = useOverlayTarget<DebitNoteDto>();
  const filter = useErpServerListFilter<
    DebitNoteStatusFilter,
    DebitNoteSortKey
  >(DEBIT_NOTE_STATUS_LABELS, {
    branchKey: branchParam,
    defaultSortDirs: DEBIT_NOTE_SORT_DEFAULT_DIRS,
  });
  const { setPaginationMeta, setStatusCounts } = filter;

  const canCreate = canOperationalMutate(context, "purchasing.create_po");
  const canDispatchReturn = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );
  const canPost = canOperationalMutate(
    context,
    "purchasing.verify_3way",
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchDebitNotes({
        branch_id: branchParam,
        status: filter.statusFilter,
        q: filter.debouncedSearch,
        page: filter.page,
        per_page: filter.perPage,
        sort: filter.sortKey,
        dir: filter.sortDir,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setNotes(res.data.data);
        setPaginationMeta(res.data.pagination ?? null);
        setStatusCounts(res.data.status_counts ?? null);
      } else {
        handleApiError(res.data, "Failed to load Debit Notes.");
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
      downloadDebitNotesCsv({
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
    fallbackError: "Failed to export Debit Notes CSV.",
  });

  const mutations = useDebitNoteWorkspaceMutations({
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
    canCreate,
    canDispatchReturn,
    canPost,
    modalError,
    setModalError,
    editTarget,
    printTarget,
    cancelTarget,
    filter,
    ...mutations,
  };
}
