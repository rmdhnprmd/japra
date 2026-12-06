"use client";

import type {
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { JournalEntriesList } from "@/components/erp/finance/journals/JournalEntriesList";
import { PendingManualJournalsCard } from "@/components/erp/finance/journals/PendingManualJournalsCard";
import {
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import type { ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchJournals,
  reverseJournalEntry,
} from "@/lib/workspace/workspaceClient";

const REDIRECT_PARAM_KEYS = ["submitted_manual_journal"] as const;
const resolveCleanHref = () => "/finance/journals";

function buildJournalsRedirectBanner(
  searchParams: URLSearchParams,
): ErpRedirectBanner | null {
  if (searchParams.get("submitted_manual_journal")) {
    return {
      kind: "notice",
      text: "Manual Journal routed to Approval Inbox (MANUAL_JOURNAL).",
    };
  }
  return null;
}

function JournalsWorkspaceContent() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildJournalsRedirectBanner,
      keysToStrip: REDIRECT_PARAM_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [pendingManual, setPendingManual] = useState<
    PendingManualJournalApprovalDto[]
  >([]);
  const [sourceFilter, setSourceFilter] = useState("");

  const canCreateJournal = canOperationalMutate(
    context,
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const jRes = await fetchJournals({
        branch_id: branchParam,
        source_type: sourceFilter || undefined,
      });
      if (!isCurrent()) return;
      if (jRes.ok && jRes.data) {
        setEntries(jRes.data.data);
        setPendingManual(jRes.data.pending_manual_approvals);
      } else {
        handleApiError(jRes.data, "Failed to load General Ledger.");
      }
    },
    [branchParam, sourceFilter, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleReverse(journalId: string, reason: string, postingDate?: string) {
    return runMutation(() => reverseJournalEntry(journalId, { reason, posting_date: postingDate }), {
      errorFallback: "Failed to post reversal journal.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Append-only Reversal ${res.data?.data.journal_number ?? ""} posted.`,
        );
        await reload();
      },
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Journals & Manual Adjustments"
      description="View immutable GL postings, submit balanced Manual Journals via Approval Inbox, and issue append-only reversals."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpSelect
            id="journals-source-filter"
            name="source_type"
            aria-label="Filter journals by source type"
            noMargin
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="w-auto bg-surface py-1.5"
          >
            <option value="">All Sources</option>
            <option value="GRN">Goods Receipt (GRN)</option>
            <option value="SALES_DO">Sales Delivery Order</option>
            <option value="SALES_INVOICE">Sales Invoice</option>
            <option value="AR_RECEIPT">AR Receipt</option>
            <option value="AP_BILL_VERIFY">AP Bill Verification</option>
            <option value="AP_PAYMENT">AP Payment</option>
            <option value="MANUAL">Manual Journal</option>
            <option value="REVERSAL">Reversal</option>
            <option value="OPENING_BALANCE">Opening Balance</option>
          </ErpSelect>
          {canCreateJournal ? (
            <ErpLinkButton href="/finance/journals/create" variant="cta">
              <Plus className="size-3.5" aria-hidden />
              <span>New Manual Journal</span>
            </ErpLinkButton>
          ) : null}
        </div>
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      beforeContent={<PendingManualJournalsCard items={pendingManual} />}
      loading={loading}
      loadingMessage="Loading General Ledger..."
      className="space-y-6"
    >
      <JournalEntriesList
        entries={entries}
        canCreateJournal={canCreateJournal}
        submitting={submitting}
        reverseError={feedback.errorMessage ?? feedback.blockPayload?.user_message ?? null}
        onClearReverseError={feedback.clearFeedback}
        onReverse={handleReverse}
      />
    </ErpListWorkspaceShell>
  );
}

export function JournalsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading General Ledger...">
      <JournalsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
