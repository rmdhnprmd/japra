"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { CoaAccountFormSection } from "@/components/erp/finance/coa/CoaAccountFormSection";
import { CoaAccountSummarySidebar } from "@/components/erp/finance/coa/CoaAccountSummarySidebar";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import { useCreateCoaAccountForm } from "@/components/erp/finance/coa/useCreateCoaAccountForm";
import { ErpSplitCreateShell } from "@/components/erp/shared/documents/ErpSplitCreateShell";

/**
 * Split-sheet creation workspace for `/finance/coa/accounts/create`.
 */
export function CreateCoaAccountWorkspace() {
  const {
    branchScope,
    feedback,
    submitting,
    values,
    readiness,
    updateValues,
    handleSubmit,
  } = useCreateCoaAccountForm();

  const branchLabel = branchScope.effectiveBranch
    ? branchScope.effectiveBranch.code
      ? `${branchScope.effectiveBranch.name} (${branchScope.effectiveBranch.code})`
      : branchScope.effectiveBranch.name
    : undefined;

  return (
    <ErpSplitCreateShell
      title="Create COA Account"
      description="Register a tenant-wide Chart of Accounts entry or a branch-specific sub-account (e.g. 1101-BR01)."
      backHref={COA_ROUTES.list}
      backLabel="Back to Chart of Accounts"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      formCanvas={
        <CoaAccountFormSection
          values={values}
          disabled={submitting}
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          activeBranches={branchScope.activeBranches}
          onBranchIdChange={branchScope.setManualBranchId}
          onChange={updateValues}
        />
      }
      dossierRail={
        <CoaAccountSummarySidebar
          values={values}
          branchLabel={branchLabel}
          readiness={readiness}
          submitting={submitting}
        />
      }
    />
  );
}
