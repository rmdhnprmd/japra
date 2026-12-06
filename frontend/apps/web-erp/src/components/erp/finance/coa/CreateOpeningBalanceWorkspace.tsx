"use client";

import { FileText } from "lucide-react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { OpeningBalanceEntriesSection } from "@/components/erp/finance/coa/OpeningBalanceEntriesSection";
import { OpeningBalanceSummarySidebar } from "@/components/erp/finance/coa/OpeningBalanceSummarySidebar";
import { useCreateOpeningBalance } from "@/components/erp/finance/coa/useCreateOpeningBalance";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

export function CreateOpeningBalanceWorkspace() {
  const {
    branchScope,
    feedback,
    submitting,
    coas,
    loadingMaster,
    mode,
    setMode,
    postingDate,
    setPostingDate,
    description,
    setDescription,
    csvContent,
    setCsvContent,
    csvRowCount,
    ledger,
    handleSubmit,
  } = useCreateOpeningBalance();

  return (
    <ErpDocumentCreateShell
      title="Submit Opening Balance"
      description="Import initial ledger balances via structured lines or bulk CSV. Any net difference is auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval."
      backHref="/finance/coa"
      backLabel="Back to Chart of Accounts"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Chart of Accounts..."
      onSubmit={handleSubmit}
      detailsSection={
        <ErpFormSectionCard
          icon={FileText}
          title="Opening Balance Header"
          description="Specify the target branch, posting date, and batch description."
        >
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {branchScope.isAllBranchesScope &&
            branchScope.activeBranches.length > 0 ? (
              <ErpFormField
                htmlFor="ob-branch-id"
                label="Target Branch"
                required
                className="sm:col-span-2"
              >
                <ErpSelect
                  id="ob-branch-id"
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

            <ErpFormField htmlFor="ob-posting-date" label="Posting Date" required>
              <ErpInput
                id="ob-posting-date"
                type="date"
                required
                value={postingDate}
                onChange={(e) => setPostingDate(e.target.value)}
              />
            </ErpFormField>

            <ErpFormField htmlFor="ob-description" label="Description">
              <ErpInput
                id="ob-description"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Branch Opening Balance — FY 2026"
              />
            </ErpFormField>
          </div>
        </ErpFormSectionCard>
      }
      wrapLinesSection={false}
      linesSection={
        <OpeningBalanceEntriesSection
          mode={mode}
          onModeChange={setMode}
          coas={coas}
          lines={ledger.lines}
          totals={ledger.totals}
          csvContent={csvContent}
          csvRowCount={csvRowCount}
          submitting={submitting}
          onCsvContentChange={setCsvContent}
          onAddLine={ledger.addLine}
          onUpdateLine={ledger.updateLine}
          onDebitChange={ledger.handleDebitChange}
          onCreditChange={ledger.handleCreditChange}
          onRemoveLine={ledger.removeLine}
        />
      }
      sidebar={
        <OpeningBalanceSummarySidebar
          branchName={branchScope.effectiveBranch?.name ?? "Default Branch"}
          postingDate={postingDate}
          mode={mode}
          lineCount={ledger.lines.length}
          csvRowCount={csvRowCount}
          totals={ledger.totals}
          submitting={submitting}
          hasCoas={coas.length > 0}
        />
      }
    />
  );
}
