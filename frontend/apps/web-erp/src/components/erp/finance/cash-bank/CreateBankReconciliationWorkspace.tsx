"use client";

import { Landmark, Plus } from "lucide-react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { BankReconciliationLinesSection } from "@/components/erp/finance/cash-bank/BankReconciliationLinesSection";
import { BankReconciliationSummarySidebar } from "@/components/erp/finance/cash-bank/BankReconciliationSummarySidebar";
import { useCreateBankReconciliation } from "@/components/erp/finance/cash-bank/useCreateBankReconciliation";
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
import { formatIdr } from "@/lib/workspace/formatters";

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
    handleAddLine,
    handleUpdateLine,
    handleRemoveLine,
    handleSubmit,
  } = useCreateBankReconciliation();

  return (
    <ErpDocumentCreateShell
      title="Start Bank Reconciliation"
      description="Record a bank statement ending balance and statement lines to reconcile against your book balance."
      backHref="/finance/cash-bank"
      backLabel="Back to Cash & Bank"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage="Loading Cash & Bank accounts..."
      onSubmit={handleSubmit}
      detailsSection={
        <div className="space-y-5">
          {accounts.length === 0 ? (
            <ErpCallout tone="warning" size="md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  No Cash or Bank accounts exist in the active branch scope yet.
                  Create an account before starting a bank reconciliation.
                </span>
                <ErpLinkButton
                  href="/finance/cash-bank/accounts/create"
                  size="sm"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Create Account</span>
                </ErpLinkButton>
              </div>
            </ErpCallout>
          ) : null}

          <ErpFormSectionCard
            icon={Landmark}
            title="Statement Details"
            description="Select the bank or cash account and enter the ending balance from your bank statement."
          >
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <ErpFormField
                htmlFor="bank-rec-account"
                label="Bank / Cash Account"
                required
                className="sm:col-span-2"
              >
                <ErpSelect
                  id="bank-rec-account"
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  <option value="">Select Bank/Cash Account...</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.coa_code} · Book: {formatIdr(a.balance)})
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>

              <ErpFormField
                htmlFor="bank-rec-date"
                label="Statement Date"
                required
              >
                <ErpInput
                  id="bank-rec-date"
                  type="date"
                  required
                  value={statementDate}
                  onChange={(e) => setStatementDate(e.target.value)}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor="bank-rec-ending"
                label="Statement Ending Balance (IDR)"
                required
              >
                <ErpInput
                  id="bank-rec-ending"
                  type="number"
                  step="1"
                  required
                  mono
                  value={endingBalance}
                  onChange={(e) => setEndingBalance(e.target.value)}
                  placeholder="Enter statement ending balance"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor="bank-rec-notes"
                label="Notes"
                className="sm:col-span-2"
              >
                <ErpTextarea
                  id="bank-rec-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional reconciliation notes or statement period reference"
                />
              </ErpFormField>
            </div>
          </ErpFormSectionCard>
        </div>
      }
      wrapLinesSection={false}
      linesSection={
        <BankReconciliationLinesSection
          lines={lines}
          submitting={submitting}
          onAddLine={handleAddLine}
          onUpdateLine={handleUpdateLine}
          onRemoveLine={handleRemoveLine}
        />
      }
      sidebar={
        <BankReconciliationSummarySidebar
          selectedAccount={selectedAccount}
          statementDate={statementDate}
          lineCount={lines.length}
          totalDebit={lineTotals.debit}
          totalCredit={lineTotals.credit}
          parsedEndingBalance={parsedEndingBalance}
          estimatedDifference={estimatedDifference}
          submitting={submitting}
          hasAccounts={accounts.length > 0}
        />
      }
    />
  );
}
