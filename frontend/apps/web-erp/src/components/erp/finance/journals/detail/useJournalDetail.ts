"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { summarizeJournalDetailLines } from "@/components/erp/finance/journals/detail/journalDetailUtils";
import { getJournalMeta } from "@/components/erp/finance/journals/journalUtils";
import { getJournalStatusMeta } from "@/components/erp/finance/shared/financeStatusTones";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchJournalDetail,
  reverseJournalEntry,
} from "@/lib/workspace/workspaceClient";

export function useJournalDetail(journalId: string) {
  const detail = useErpDocumentDetail<JournalEntryDetailDto>({
    documentId: journalId,
    fetcher: fetchJournalDetail,
    errorFallback: "Failed to load Journal Entry details.",
  });

  const [showReverseForm, setShowReverseForm] = useState(false);

  const canCreateJournal = canOperationalMutate(
    detail.context,
    "finance.journal_create",
    "approvals.approve_level1",
  );

  const entry = detail.data;

  const meta = useMemo(() => (entry ? getJournalMeta(entry) : null), [entry]);
  const statusMeta = useMemo(
    () => (entry ? getJournalStatusMeta(entry) : null),
    [entry],
  );
  const lineSummary = useMemo(
    () => (entry ? summarizeJournalDetailLines(entry) : null),
    [entry],
  );

  const canReverse = Boolean(entry && canCreateJournal && meta?.canReverse);

  function toggleReverseForm() {
    setShowReverseForm((prev) => !prev);
  }

  function closeReverseForm() {
    setShowReverseForm(false);
  }

  async function handleReverse(reason: string, postingDate?: string) {
    const ok = await detail.runMutation(
      () => reverseJournalEntry(journalId, { reason, posting_date: postingDate }),
      {
        errorFallback: "Failed to post reversal journal.",
        onSuccess: async (res) => {
          detail.feedback.setNotice(
            `Append-only Reversal ${res.data?.data.journal_number ?? ""} posted.`,
          );
          await detail.reload();
        },
      },
    );

    if (ok) {
      setShowReverseForm(false);
    }

    return ok;
  }

  return {
    ...detail,
    meta,
    statusMeta,
    lineSummary,
    canCreateJournal,
    canReverse,
    showReverseForm,
    toggleReverseForm,
    closeReverseForm,
    handleReverse,
  };
}
