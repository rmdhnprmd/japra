"use client";

import type {
  CoaAccountDto,
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { JournalEntriesList } from "@/components/erp/finance/JournalEntriesList";
import { ManualJournalFormCard } from "@/components/erp/finance/ManualJournalFormCard";
import { PendingManualJournalsCard } from "@/components/erp/finance/PendingManualJournalsCard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { canOperationalMutate, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  fetchCoaAccounts,
  fetchJournals,
  reverseJournalEntry,
  submitManualJournal,
} from "@/lib/workspace/workspaceClient";

export function JournalsWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [pendingManual, setPendingManual] = useState<PendingManualJournalApprovalDto[]>([]);
  const [coas, setCoas] = useState<CoaAccountDto[]>([]);
  const [sourceFilter, setSourceFilter] = useState("");

  const branchParam = resolveBranchParam(selectedScope);
  const canCreateJournal = canOperationalMutate(context, "finance.journal_create");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [jRes, coaRes] = await Promise.all([
        fetchJournals({ branch_id: branchParam, source_type: sourceFilter || undefined }),
        fetchCoaAccounts(branchParam),
      ]);
      if (!isCurrent()) return;
      if (jRes.ok && jRes.data) {
        setEntries(jRes.data.data);
        setPendingManual(jRes.data.pending_manual_approvals);
      } else {
        handleApiError(jRes.data, "Failed to load General Ledger.");
      }
      if (coaRes.ok && coaRes.data) setCoas(coaRes.data.data);
    },
    [branchParam, sourceFilter, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSubmitManual(
    payload: Omit<Parameters<typeof submitManualJournal>[0], "branch_id">,
  ) {
    return runMutation(() => submitManualJournal({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to submit manual journal.",
      onSuccess: async () => {
        feedback.setNotice("Manual Journal routed to Approval Inbox (MANUAL_JOURNAL).");
        await reload();
      },
    });
  }

  async function handleReverse(journalId: string, reason: string) {
    return runMutation(() => reverseJournalEntry(journalId, { reason }), {
      errorFallback: "Failed to post reversal journal.",
      onSuccess: async (res) => {
        feedback.setNotice(`Append-only Reversal ${res.data?.data.journal_number ?? ""} posted.`);
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Append-Only General Ledger"
        title="Journals & Manual Adjustments"
        description="View immutable GL postings, submit balanced Manual Journals via Approval Inbox, and issue append-only reversals."
        actions={
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <option value="">All Sources</option>
            <option value="GRN">GRN</option>
            <option value="SALES_DO">SALES_DO</option>
            <option value="SALES_INVOICE">SALES_INVOICE</option>
            <option value="AR_RECEIPT">AR_RECEIPT</option>
            <option value="AP_BILL_VERIFY">AP_BILL_VERIFY</option>
            <option value="AP_PAYMENT">AP_PAYMENT</option>
            <option value="MANUAL">MANUAL</option>
            <option value="REVERSAL">REVERSAL</option>
            <option value="OPENING_BALANCE">OPENING_BALANCE</option>
          </select>
        }
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreateJournal ? (
        <ManualJournalFormCard coas={coas} submitting={submitting} onSubmit={handleSubmitManual} />
      ) : null}

      <PendingManualJournalsCard items={pendingManual} />

      {loading ? (
        <ErpStatusBox message="Loading General Ledger..." />
      ) : (
        <JournalEntriesList
          entries={entries}
          canCreateJournal={canCreateJournal}
          submitting={submitting}
          onReverse={handleReverse}
        />
      )}
    </div>
  );
}
