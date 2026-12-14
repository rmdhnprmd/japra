"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { TaxAmendmentFormSection } from "@/components/erp/finance/periods-claims/TaxAmendmentFormSection";
import { TaxAmendmentSummarySidebar } from "@/components/erp/finance/periods-claims/TaxAmendmentSummarySidebar";
import { useCreateTaxAmendmentForm } from "@/components/erp/finance/periods-claims/useCreateTaxAmendmentForm";
import { ErpSplitCreateShell } from "@/components/erp/shared/documents/ErpSplitCreateShell";

/**
 * Split-sheet creation workspace for `/finance/periods/tax-amendments/create`.
 */
export function CreateTaxAmendmentWorkspace() {
  const {
    branchScope,
    feedback,
    submitting,
    values,
    parsedDpp,
    parsedTax,
    readiness,
    updateValues,
    handleApplyStatutoryRate,
    handleSubmit,
  } = useCreateTaxAmendmentForm();

  return (
    <ErpSplitCreateShell
      title="Create Tax Amendment Draft"
      description="Record a retroactive Tax Amendment (SPT Pembetulan) for PPN, PB1, PPh 21, or PPh 23 CSV export and BPE receipt filing."
      backHref="/finance/periods?tab=SPT"
      backLabel="Back to Tax Amendments"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      formCanvas={
        <TaxAmendmentFormSection
          values={values}
          parsedDpp={parsedDpp}
          disabled={submitting}
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          activeBranches={branchScope.activeBranches}
          onBranchChange={branchScope.setManualBranchId}
          onChange={updateValues}
          onApplyStatutoryRate={handleApplyStatutoryRate}
        />
      }
      dossierRail={
        <TaxAmendmentSummarySidebar
          branchName={branchScope.effectiveBranch?.name ?? "Active Branch"}
          branchCode={branchScope.effectiveBranch?.code}
          values={values}
          parsedDpp={parsedDpp}
          parsedTax={parsedTax}
          readiness={readiness}
          submitting={submitting}
        />
      }
    />
  );
}
