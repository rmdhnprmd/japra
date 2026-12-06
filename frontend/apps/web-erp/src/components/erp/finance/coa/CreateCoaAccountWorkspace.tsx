"use client";

import type { CoaAccountType } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { CoaAccountFormSection } from "@/components/erp/finance/coa/CoaAccountFormSection";
import { CoaAccountSummarySidebar } from "@/components/erp/finance/coa/CoaAccountSummarySidebar";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createCoaAccount } from "@/lib/workspace/workspaceClient";

export function CreateCoaAccountWorkspace() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<CoaAccountType>("ASSET");
  const [branchScoped, setBranchScoped] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const resolvedBranchId = branchScoped
    ? branchScope.effectiveBranchId || branchScope.branchParam || null
    : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const trimmedCode = code.trim();
    const trimmedName = name.trim();

    if (!trimmedCode) {
      feedback.setErrorMessage("Account code is required.");
      return;
    }

    if (!trimmedName) {
      feedback.setErrorMessage("Account name is required.");
      return;
    }

    if (branchScoped && !resolvedBranchId) {
      feedback.setErrorMessage(
        "Select a target branch for branch-scoped accounts.",
      );
      return;
    }

    await executeMutation(
      () =>
        createCoaAccount({
          branch_id: resolvedBranchId,
          code: trimmedCode,
          name: trimmedName,
          account_type: accountType,
          is_interbranch_clearing: isClearing,
        }),
      {
        errorFallback: "Failed to create COA account.",
        onSuccess: (res) => {
          const createdCode = res.data?.data.code ?? trimmedCode;
          router.push(
            `/finance/coa?created_coa=${encodeURIComponent(createdCode)}`,
          );
        },
      },
    );
  }

  return (
    <ErpDocumentCreateShell
      title="Create COA Account"
      description="Register a tenant-wide Chart of Accounts entry or a branch-specific sub-account (e.g. 1101-BR01)."
      backHref="/finance/coa"
      backLabel="Back to Chart of Accounts"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      detailsSection={
        <CoaAccountFormSection
          code={code}
          name={name}
          accountType={accountType}
          branchScoped={branchScoped}
          isClearing={isClearing}
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          activeBranches={branchScope.activeBranches}
          onCodeChange={setCode}
          onNameChange={setName}
          onAccountTypeChange={setAccountType}
          onBranchScopedChange={setBranchScoped}
          onBranchIdChange={branchScope.setManualBranchId}
          onIsClearingChange={setIsClearing}
        />
      }
      sidebar={
        <CoaAccountSummarySidebar
          code={code}
          name={name}
          accountType={accountType}
          branchScoped={branchScoped}
          branchName={branchScope.effectiveBranch?.name}
          isClearing={isClearing}
          submitting={submitting}
        />
      }
    />
  );
}
