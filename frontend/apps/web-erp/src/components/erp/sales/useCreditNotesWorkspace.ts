"use client";

import type { CreditNoteDto, CreditNoteStatus } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { matchesSalesDocumentSearch } from "@/components/erp/sales/salesDocumentUtils";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import {
  useErpListFilter,
  type StatusLabelOption,
} from "@/components/erp/shared/useErpListFilter";
import { createModeRedirectBannerBuilder } from "@/components/erp/shared/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/useErpWorkspaceBootstrap";
import {
  fetchCreditNotes,
  postCreditNoteReversal,
  submitCreditNote,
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

function matchesCreditNoteSearch(cn: CreditNoteDto, query: string): boolean {
  return (
    matchesSalesDocumentSearch(cn.cn_number, cn, query) ||
    (cn.invoice_number ?? "").toLowerCase().includes(query) ||
    cn.reason.toLowerCase().includes(query)
  );
}

/**
 * Coordinates data loading, filtering, redirect banners, and mutations for the Credit Notes workspace.
 */
export function useCreditNotesWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation, redirectBanner } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_PARAM_KEYS,
        resolveCleanHref: () => "/sales/credit-notes",
      },
    });
  const { handleApiError } = feedback;

  const [notes, setNotes] = useState<CreditNoteDto[]>([]);
  const filter = useErpListFilter(
    notes,
    CREDIT_NOTE_STATUS_LABELS,
    matchesCreditNoteSearch,
  );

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
      const cnRes = await fetchCreditNotes(branchParam);
      if (!isCurrent()) return;
      if (cnRes.ok && cnRes.data) setNotes(cnRes.data.data);
      else handleApiError(cnRes.data, "Failed to load Credit Notes.");
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSubmitCn(cnId: string) {
    await runMutation(() => submitCreditNote(cnId), {
      errorFallback: "Failed to submit Credit Note.",
      successNotice: "Credit Note submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handlePostReversal(cnId: string) {
    await runMutation(() => postCreditNoteReversal(cnId), {
      errorFallback: "Failed to post Credit Note AR reversal.",
      successNotice:
        "Credit Note AR reversal posted (Debit 4102 Sales Returns, Credit 1120 AR).",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  return {
    feedback,
    redirectBanner,
    loading,
    submitting,
    canCreatePage,
    canCreate,
    canPost,
    filter,
    handleSubmitCn,
    handlePostReversal,
  };
}
