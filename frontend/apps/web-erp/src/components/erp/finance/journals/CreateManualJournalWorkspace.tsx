"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ManualJournalDetailsSection } from "@/components/erp/finance/journals/ManualJournalDetailsSection";
import { ManualJournalLinesSection } from "@/components/erp/finance/journals/ManualJournalLinesSection";
import { ManualJournalSummarySidebar } from "@/components/erp/finance/journals/ManualJournalSummarySidebar";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import { useCreateManualJournal } from "@/components/erp/finance/journals/useCreateManualJournal";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

const LOADING_MESSAGE = "Loading Manual Journal form...";

/**
 * Split-sheet creation workspace for `/finance/journals/create`.
 */
function CreateManualJournalWorkspaceContent() {
  const {
    branchScope,
    selectedBranch,
    feedback,
    submitting,
    coas,
    projects,
    loadingMaster,
    postingDate,
    setPostingDate,
    description,
    setDescription,
    dimensions,
    setDimensions,
    ledger,
    hasDuplicateSingleCoa,
    readiness,
    handleAutoBalanceLine,
    handleSubmit,
  } = useCreateManualJournal();

  return (
    <ErpSplitCreateShell
      title="Submit Manual Journal"
      description="Prepare a balanced manual journal entry routed through the Approval Inbox before posting to the General Ledger."
      backHref={JOURNAL_ROUTES.list}
      backLabel="Back to Journals"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Chart of Accounts..."
      onSubmit={handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <ManualJournalDetailsSection
            branchScope={branchScope}
            coas={coas}
            postingDate={postingDate}
            description={description}
            dimensions={dimensions}
            disabled={submitting}
            onPostingDateChange={setPostingDate}
            onDescriptionChange={setDescription}
            onDimensionsChange={setDimensions}
          />

          <ManualJournalLinesSection
            coas={coas}
            projects={projects}
            lines={ledger.lines}
            totals={ledger.totals}
            hasDuplicateSingleCoa={hasDuplicateSingleCoa}
            submitting={submitting}
            onAddLine={ledger.addLine}
            onUpdateLine={ledger.updateLine}
            onDebitChange={ledger.handleDebitChange}
            onCreditChange={ledger.handleCreditChange}
            onAutoBalanceLine={handleAutoBalanceLine}
            onRemoveLine={ledger.removeLine}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <ManualJournalSummarySidebar
          branchLabel={
            selectedBranch ? `${selectedBranch.name} (${selectedBranch.code})` : null
          }
          postingDate={postingDate}
          description={description}
          lineCount={ledger.lines.length}
          totals={ledger.totals}
          readiness={readiness}
          submitting={submitting}
          hasCoas={coas.length > 0}
          hasDuplicateSingleCoa={hasDuplicateSingleCoa}
        />
      }
    />
  );
}

export function CreateManualJournalWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <CreateManualJournalWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
