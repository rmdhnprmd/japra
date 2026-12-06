"use client";

import type { CreditNoteDto, CreditNoteStatus } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  SALES_BASE_SORT_DEFAULT_DIRS,
  type SalesBaseSortKey,
} from "@/components/erp/sales/shared/salesDocumentUtils";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpServerListFilter } from "@/components/erp/shared/hooks/useErpServerListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { UpdateDraftCreditNotePayload } from "@/components/erp/sales/credit-notes/CreditNoteEditModal";
import {
  cancelCreditNote,
  downloadCreditNotePdf,
  fetchCreditNotes,
  postCreditNoteReversal,
  submitCreditNote,
  updateCreditNote,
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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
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
  const canPost = hasWorkspacePermission(
    context,
    "sales.verify_ar",
    "sales.create_invoice",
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

  async function handleUpdateDraft(
    cnId: string,
    payload: UpdateDraftCreditNotePayload,
  ): Promise<boolean> {
    return runMutation(() => updateCreditNote(cnId, payload), {
      errorFallback: "Failed to update draft Credit Note.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} updated.`,
        );
        await reload();
      },
    });
  }

  async function handleSubmitCn(cnId: string) {
    await runMutation(() => submitCreditNote(cnId), {
      errorFallback: "Failed to submit Credit Note.",
      errorTarget: "feedback",
      successNotice: "Credit Note submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleCancelDraft(cnId: string): Promise<boolean> {
    return runMutation(() => cancelCreditNote(cnId), {
      errorFallback: "Failed to cancel draft Credit Note.",
      onSuccess: async (res) => {
        cancelTarget.close();
        feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} cancelled.`,
        );
        await reload();
      },
    });
  }

  async function handlePostReversal(cnId: string) {
    await runMutation(() => postCreditNoteReversal(cnId), {
      errorFallback: "Failed to post Credit Note AR reversal.",
      errorTarget: "feedback",
      successNotice:
        "Credit Note AR reversal posted (Debit 4102 Sales Returns, Credit 1120 AR).",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleDownloadPdf(cn: CreditNoteDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(cn.id);
    try {
      const res = await downloadCreditNotePdf(cn.id, `${cn.cn_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download the Credit Note PDF.");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    feedback,
    redirectBanner,
    notes,
    loading,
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
