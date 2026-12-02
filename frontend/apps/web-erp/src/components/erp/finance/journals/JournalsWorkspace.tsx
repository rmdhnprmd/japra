"use client";

import type {
  CoaAccountDto,
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { JournalEntriesList } from "@/components/erp/finance/journals/JournalEntriesList";
import { ManualJournalFormCard } from "@/components/erp/finance/journals/ManualJournalFormCard";
import { PendingManualJournalsCard } from "@/components/erp/finance/journals/PendingManualJournalsCard";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchCoaAccounts,
  fetchJournals,
  reverseJournalEntry,
  submitManualJournal,
} from "@/lib/workspace/workspaceClient";

export function JournalsWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [pendingManual, setPendingManual] = useState<PendingManualJournalApprovalDto[]>([]);
  const [coas, setCoas] = useState<CoaAccountDto[]>([]);
  const [sourceFilter, setSourceFilter] = useState("");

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
      successNotice: "Manual Journal routed to Approval Inbox (MANUAL_JOURNAL).",
      onSuccess: reload,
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
    <ErpListWorkspaceShell
      title="Journals & Manual Adjustments"
      description="View immutable GL postings, submit balanced Manual Journals via Approval Inbox, and issue append-only reversals."
      headerActions={
        <ErpSelect
          aria-label="Filter journals by source type"
          noMargin
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="w-auto bg-surface py-1.5"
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
        </ErpSelect>
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      beforeContent={
        <>
          {canCreateJournal ? (
            <ManualJournalFormCard coas={coas} submitting={submitting} onSubmit={handleSubmitManual} />
          ) : null}
          <PendingManualJournalsCard items={pendingManual} />
        </>
      }
      loading={loading}
      loadingMessage="Loading General Ledger..."
      className="space-y-6"
    >
      <JournalEntriesList
        entries={entries}
        canCreateJournal={canCreateJournal}
        submitting={submitting}
        onReverse={handleReverse}
      />
    </ErpListWorkspaceShell>
  );
}
