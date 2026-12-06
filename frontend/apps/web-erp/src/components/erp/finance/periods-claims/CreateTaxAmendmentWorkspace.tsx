"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  TAX_AMENDMENT_TYPES,
  TaxAmendmentFormSection,
  type TaxAmendmentType,
} from "@/components/erp/finance/periods-claims/TaxAmendmentFormSection";
import { TaxAmendmentSummarySidebar } from "@/components/erp/finance/periods-claims/TaxAmendmentSummarySidebar";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createTaxAmendment } from "@/lib/workspace/workspaceClient";

const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function CreateTaxAmendmentWorkspace() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [originalPeriod, setOriginalPeriod] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [amendedPeriod, setAmendedPeriod] = useState("");
  const [taxType, setTaxType] = useState<TaxAmendmentType>("PPN");
  const [dppAmount, setDppAmount] = useState("1000000");
  const [taxAmount, setTaxAmount] = useState("110000");
  const [notes, setNotes] = useState("");

  const resolvedBranchId =
    branchScope.effectiveBranchId || branchScope.branchParam;
  const parsedDpp = Number(dppAmount) || 0;
  const parsedTax = Number(taxAmount) || 0;
  const taxTypeLabel =
    TAX_AMENDMENT_TYPES.find((item) => item.value === taxType)?.label ??
    taxType;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const trimmedOrig = originalPeriod.trim();
    const trimmedAmended = amendedPeriod.trim();

    if (!YEAR_MONTH_REGEX.test(trimmedOrig)) {
      feedback.setErrorMessage(
        "Original period must use YYYY-MM format (01-12).",
      );
      return;
    }

    if (trimmedAmended && !YEAR_MONTH_REGEX.test(trimmedAmended)) {
      feedback.setErrorMessage(
        "Amended period must use YYYY-MM format (01-12).",
      );
      return;
    }

    if (!resolvedBranchId) {
      feedback.setErrorMessage(
        "Select a target branch for this Tax Amendment draft.",
      );
      return;
    }

    if (parsedDpp < 0 || parsedTax < 0) {
      feedback.setErrorMessage("DPP and Tax Amount must be 0 or greater.");
      return;
    }

    await executeMutation(
      () =>
        createTaxAmendment({
          branch_id: resolvedBranchId,
          original_period_ym: trimmedOrig,
          amended_period_ym: trimmedAmended || undefined,
          tax_type: taxType,
          dpp_amount: parsedDpp,
          tax_amount: parsedTax,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to create Tax Amendment draft.",
        onSuccess: (res) => {
          const createdType = res.data?.data.tax_type ?? taxType;
          const createdPeriod =
            res.data?.data.original_period_ym ?? trimmedOrig;
          router.push(
            `/finance/periods?tab=SPT&created_spt=${encodeURIComponent(
              `${createdType} (${createdPeriod})`,
            )}`,
          );
        },
      },
    );
  }

  return (
    <ErpDocumentCreateShell
      title="Create Tax Amendment Draft"
      description="Record a retroactive Tax Amendment (SPT Pembetulan) for PPN, PB1, PPh 21, or PPh 23 CSV export and BPE receipt filing."
      backHref="/finance/periods?tab=SPT"
      backLabel="Back to Tax Amendments"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      detailsSection={
        <TaxAmendmentFormSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          activeBranches={branchScope.activeBranches}
          originalPeriod={originalPeriod}
          amendedPeriod={amendedPeriod}
          taxType={taxType}
          dppAmount={dppAmount}
          taxAmount={taxAmount}
          notes={notes}
          onBranchChange={branchScope.setManualBranchId}
          onOriginalPeriodChange={setOriginalPeriod}
          onAmendedPeriodChange={setAmendedPeriod}
          onTaxTypeChange={setTaxType}
          onDppAmountChange={setDppAmount}
          onTaxAmountChange={setTaxAmount}
          onNotesChange={setNotes}
        />
      }
      sidebar={
        <TaxAmendmentSummarySidebar
          branchName={branchScope.effectiveBranch?.name ?? "Active Branch"}
          originalPeriod={originalPeriod}
          amendedPeriod={amendedPeriod}
          taxTypeLabel={taxTypeLabel}
          parsedDpp={parsedDpp}
          parsedTax={parsedTax}
          submitting={submitting}
        />
      }
    />
  );
}
