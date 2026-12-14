"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { CashBankAccountFormSection } from "@/components/erp/finance/cash-bank/CashBankAccountFormSection";
import { CashBankAccountSummarySidebar } from "@/components/erp/finance/cash-bank/CashBankAccountSummarySidebar";
import { useCreateCashBankAccountForm } from "@/components/erp/finance/cash-bank/useCreateCashBankAccountForm";
import { ErpSplitCreateShell } from "@/components/erp/shared/documents/ErpSplitCreateShell";

/**
 * Split-sheet creation workspace for `/finance/cash-bank/accounts/create`.
 */
export function CreateCashBankAccountWorkspace() {
  const {
    branchScope,
    feedback,
    submitting,
    values,
    parsedOpeningBalance,
    updateValues,
    handleSubmit,
  } = useCreateCashBankAccountForm();

  const isBranchSelected =
    !branchScope.isAllBranchesScope || Boolean(branchScope.effectiveBranchId);

  return (
    <ErpSplitCreateShell
      title="Create Cash / Bank Account"
      description="Register a branch cash register, bank account, or payment clearing account linked to your Chart of Accounts."
      backHref="/finance/cash-bank"
      backLabel="Back to Cash & Bank"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      formCanvas={
        <CashBankAccountFormSection
          values={values}
          disabled={submitting}
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          activeBranches={branchScope.activeBranches}
          onBranchChange={branchScope.setManualBranchId}
          onChange={updateValues}
        />
      }
      dossierRail={
        <CashBankAccountSummarySidebar
          branchName={branchScope.effectiveBranch?.name ?? "Default Branch"}
          branchCode={branchScope.effectiveBranch?.code}
          isBranchSelected={isBranchSelected}
          values={values}
          parsedOpeningBalance={parsedOpeningBalance}
          submitting={submitting}
        />
      }
    />
  );
}
