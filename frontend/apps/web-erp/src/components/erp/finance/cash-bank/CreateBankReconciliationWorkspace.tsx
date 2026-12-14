"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { BankReconciliationLinesSection } from "@/components/erp/finance/cash-bank/BankReconciliationLinesSection";
import { BankReconciliationStatementSection } from "@/components/erp/finance/cash-bank/BankReconciliationStatementSection";
import { BankReconciliationSummarySidebar } from "@/components/erp/finance/cash-bank/BankReconciliationSummarySidebar";
import { useCreateBankReconciliation } from "@/components/erp/finance/cash-bank/useCreateBankReconciliation";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";

/**
 * Split-sheet creation workspace for `/finance/cash-bank/reconciliations/create`.
 */
export function CreateBankReconciliationWorkspace() {
  const {
    feedback,
    submitting,
    loadingMaster,
    accounts,
    accountId,
    setAccountId,
    selectedAccount,
    statementDate,
    setStatementDate,
    endingBalance,
    setEndingBalance,
    parsedEndingBalance,
    estimatedDifference,
    notes,
    setNotes,
    lines,
    lineTotals,
    readiness,
    handleApplyBookBalance,
    handleAddLine,
    handleImportCsv,
    handleUpdateLine,
    handleRemoveLine,
    handleSubmit,
  } = useCreateBankReconciliation();

  return (
    <ErpSplitCreateShell
      title="Start Bank Reconciliation"
      description="Record a bank statement ending balance and statement lines to reconcile against your book balance."
      backHref="/finance/cash-bank"
      backLabel="Back to Cash & Bank"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Cash & Bank accounts..."
      onSubmit={handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <BankReconciliationStatementSection
            accounts={accounts}
            accountId={accountId}
            selectedAccount={selectedAccount}
            statementDate={statementDate}
            endingBalance={endingBalance}
            disabled={submitting}
            onAccountChange={setAccountId}
            onStatementDateChange={setStatementDate}
            onEndingBalanceChange={setEndingBalance}
            onApplyBookBalance={handleApplyBookBalance}
          />

          <BankReconciliationLinesSection
            lines={lines}
            submitting={submitting}
            onAddLine={handleAddLine}
            onImportCsv={(file) => void handleImportCsv(file)}
            onUpdateLine={handleUpdateLine}
            onRemoveLine={handleRemoveLine}
          />

          <ErpSplitNotesSection
            id="bank-rec-notes"
            title="Reconciliation Notes"
            description="Optional statement period reference or remarks for reviewers."
            label="Notes"
            placeholder="Optional reconciliation notes or statement period reference"
            value={notes}
            onChange={setNotes}
            maxLength={500}
            rows={3}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <BankReconciliationSummarySidebar
          selectedAccount={selectedAccount}
          statementDate={statementDate}
          lineCount={lines.length}
          totalDebit={lineTotals.debit}
          totalCredit={lineTotals.credit}
          parsedEndingBalance={parsedEndingBalance}
          estimatedDifference={estimatedDifference}
          readiness={readiness}
          submitting={submitting}
          hasAccounts={accounts.length > 0}
        />
      }
    />
  );
}
