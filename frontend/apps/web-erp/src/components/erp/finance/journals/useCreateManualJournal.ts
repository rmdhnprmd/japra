"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  useFinanceCoaOptions,
  useFinanceLedgerLines,
} from "@/components/erp/finance/useFinanceLedgerLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { submitManualJournal } from "@/lib/workspace/workspaceClient";

export function useCreateManualJournal() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [postingDate, setPostingDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("");

  const effectiveBranchId =
    branchScope.effectiveBranchId || branchScope.branchParam;

  const { coas, loading: loadingMaster } = useFinanceCoaOptions(
    effectiveBranchId,
    feedback.handleApiError,
  );

  const ledger = useFinanceLedgerLines({
    initialCount: 2,
    minLines: 2,
    keyPrefix: "line",
  });

  const selectedBranch = useMemo(
    () =>
      branchScope.activeBranches.find(
        (branch) => branch.id === branchScope.effectiveBranchId,
      ) ?? null,
    [branchScope.activeBranches, branchScope.effectiveBranchId],
  );

  const hasDuplicateSingleCoa =
    ledger.lines.every((line) => Boolean(line.coa_code)) &&
    ledger.totals.distinctCoaCount < 2;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      feedback.setErrorMessage("Journal description / memo is required.");
      return;
    }

    if (ledger.lines.length < 2) {
      feedback.setErrorMessage("A manual journal requires at least 2 lines.");
      return;
    }

    const preparedLines = ledger.lines.map((line) => ({
      coa_code: line.coa_code,
      debit: Number(line.debit) || 0,
      credit: Number(line.credit) || 0,
      memo: line.memo.trim() || trimmedDesc,
    }));

    if (preparedLines.some((line) => !line.coa_code)) {
      feedback.setErrorMessage(
        "Please select a COA account for every journal line.",
      );
      return;
    }

    const invalidLineAmount = preparedLines.some(
      (line) =>
        (line.debit <= 0 && line.credit <= 0) ||
        (line.debit > 0 && line.credit > 0) ||
        line.debit < 0 ||
        line.credit < 0,
    );
    if (invalidLineAmount) {
      feedback.setErrorMessage(
        "Each line must have either a Debit or a Credit amount greater than 0 (not both).",
      );
      return;
    }

    if (ledger.totals.distinctCoaCount < 2) {
      feedback.setErrorMessage(
        "Debit and Credit lines must use at least 2 distinct COA accounts.",
      );
      return;
    }

    if (!ledger.totals.isBalanced) {
      feedback.setErrorMessage(
        "Journal entry is not balanced. Total Debit must equal Total Credit.",
      );
      return;
    }

    await executeMutation(
      () =>
        submitManualJournal({
          branch_id: effectiveBranchId || undefined,
          posting_date: postingDate,
          description: trimmedDesc,
          lines: preparedLines,
        }),
      {
        errorFallback: "Failed to submit manual journal.",
        onSuccess: () => {
          router.push("/finance/journals?submitted_manual_journal=1");
        },
      },
    );
  }

  return {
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
  };
}
