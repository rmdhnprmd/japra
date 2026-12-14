"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { OpeningBalanceDetailsSection } from "@/components/erp/finance/coa/OpeningBalanceDetailsSection";
import { OpeningBalanceEntriesSection } from "@/components/erp/finance/coa/OpeningBalanceEntriesSection";
import { OpeningBalanceSummarySidebar } from "@/components/erp/finance/coa/OpeningBalanceSummarySidebar";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import { useCreateOpeningBalance } from "@/components/erp/finance/coa/useCreateOpeningBalance";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";

/**
 * Split-sheet creation workspace for `/finance/coa/opening-balances/create`.
 */
export function CreateOpeningBalanceWorkspace() {
  const {
    branchScope,
    selectedBranch,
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
    readiness,
    handleLoadCsvSample,
    handleClearCsv,
    handleSubmit,
  } = useCreateOpeningBalance();

  return (
    <ErpSplitCreateShell
      title="Submit Opening Balance"
      description="Import initial ledger balances via structured lines or bulk CSV. Any net difference is auto-balanced against 3999 Opening Balance Equity and routed to Tier 2 Approval."
      backHref={COA_ROUTES.list}
      backLabel="Back to Chart of Accounts"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Chart of Accounts..."
      onSubmit={handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <OpeningBalanceDetailsSection
            branchScope={branchScope}
            postingDate={postingDate}
            description={description}
            disabled={submitting}
            onPostingDateChange={setPostingDate}
            onDescriptionChange={setDescription}
          />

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
            onLoadCsvSample={handleLoadCsvSample}
            onClearCsv={handleClearCsv}
            onAddLine={ledger.addLine}
            onUpdateLine={ledger.updateLine}
            onDebitChange={ledger.handleDebitChange}
            onCreditChange={ledger.handleCreditChange}
            onRemoveLine={ledger.removeLine}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <OpeningBalanceSummarySidebar
          branchLabel={
            selectedBranch
              ? `${selectedBranch.name} (${selectedBranch.code})`
              : null
          }
          postingDate={postingDate}
          description={description}
          mode={mode}
          lineCount={ledger.lines.length}
          csvRowCount={csvRowCount}
          totals={ledger.totals}
          readiness={readiness}
          submitting={submitting}
          hasCoas={coas.length > 0}
        />
      }
    />
  );
}
