"use client";

import { FileText } from "lucide-react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ManualJournalLinesSection } from "@/components/erp/finance/journals/ManualJournalLinesSection";
import { ManualJournalSummarySidebar } from "@/components/erp/finance/journals/ManualJournalSummarySidebar";
import { useCreateManualJournal } from "@/components/erp/finance/journals/useCreateManualJournal";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpLinkButton,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

export function CreateManualJournalWorkspace() {
  const {
    branchScope,
    selectedBranch,
    feedback,
    submitting,
    coas,
    loadingMaster,
    postingDate,
    setPostingDate,
    description,
    setDescription,
    ledger,
    hasDuplicateSingleCoa,
    handleSubmit,
  } = useCreateManualJournal();

  return (
    <ErpDocumentCreateShell
      title="Submit Manual Journal"
      description="Prepare a balanced manual journal entry routed through the Approval Inbox before posting to the General Ledger."
      backHref="/finance/journals"
      backLabel="Back to Journals"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Chart of Accounts..."
      onSubmit={handleSubmit}
      detailsSection={
        <div className="space-y-5">
          {coas.length === 0 ? (
            <ErpCallout tone="warning" size="md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  No Chart of Accounts entries are available for the active branch
                  scope. Create COA accounts before submitting a manual journal.
                </span>
                <ErpLinkButton href="/finance/coa" size="sm">
                  <span>Open Chart of Accounts</span>
                </ErpLinkButton>
              </div>
            </ErpCallout>
          ) : null}

          <ErpFormSectionCard
            icon={FileText}
            title="Journal Details"
            description="Set the posting date and memo describing the purpose of this manual adjustment."
          >
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {branchScope.isAllBranchesScope &&
              branchScope.activeBranches.length > 0 ? (
                <ErpFormField
                  htmlFor="mj-branch-id"
                  label="Target Branch"
                  required
                  className="sm:col-span-2"
                >
                  <ErpSelect
                    id="mj-branch-id"
                    required
                    value={branchScope.effectiveBranchId}
                    onChange={(e) => branchScope.setManualBranchId(e.target.value)}
                  >
                    {branchScope.activeBranches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name} ({branch.code})
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
              ) : null}

              <ErpFormField htmlFor="mj-posting-date" label="Posting Date" required>
                <ErpInput
                  id="mj-posting-date"
                  type="date"
                  required
                  value={postingDate}
                  onChange={(e) => setPostingDate(e.target.value)}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor="mj-description"
                label="Journal Memo / Description"
                required
                className="sm:col-span-2"
              >
                <ErpTextarea
                  id="mj-description"
                  rows={2}
                  required
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Monthly accrued utility expense or petty cash adjustment"
                />
              </ErpFormField>
            </div>
          </ErpFormSectionCard>
        </div>
      }
      wrapLinesSection={false}
      linesSection={
        <ManualJournalLinesSection
          coas={coas}
          lines={ledger.lines}
          totals={ledger.totals}
          hasDuplicateSingleCoa={hasDuplicateSingleCoa}
          submitting={submitting}
          onAddLine={ledger.addLine}
          onUpdateLine={ledger.updateLine}
          onDebitChange={ledger.handleDebitChange}
          onCreditChange={ledger.handleCreditChange}
          onRemoveLine={ledger.removeLine}
        />
      }
      sidebar={
        <ManualJournalSummarySidebar
          branchLabel={
            selectedBranch ? `${selectedBranch.name} (${selectedBranch.code})` : null
          }
          postingDate={postingDate}
          lineCount={ledger.lines.length}
          totals={ledger.totals}
          submitting={submitting}
          hasCoas={coas.length > 0}
          hasDuplicateSingleCoa={hasDuplicateSingleCoa}
        />
      }
    />
  );
}
