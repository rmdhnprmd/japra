"use client";

import type { JournalEntryDetailDto } from "@japra/api-contract";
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

  const canCreateJournal = canOperationalMutate(
    detail.context,
    "finance.journal_create",
    "approvals.approve_level1",
  );

  async function handleReverse(reason: string, postingDate?: string) {
    return detail.runMutation(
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
  }

  return {
    ...detail,
    canCreateJournal,
    handleReverse,
  };
}
