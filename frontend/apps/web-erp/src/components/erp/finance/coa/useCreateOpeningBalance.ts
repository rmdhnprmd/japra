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
import { submitOpeningBalance } from "@/lib/workspace/workspaceClient";

export type OpeningBalanceInputMode = "manual" | "csv";

export function useCreateOpeningBalance() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [mode, setMode] = useState<OpeningBalanceInputMode>("manual");
  const [postingDate, setPostingDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("Branch Opening Balance");
  const [csvContent, setCsvContent] = useState("");

  const effectiveBranchId =
    branchScope.effectiveBranchId || branchScope.branchParam;

  const { coas, loading: loadingMaster } = useFinanceCoaOptions(
    effectiveBranchId,
    feedback.handleApiError,
  );

  const ledger = useFinanceLedgerLines({
    initialCount: 1,
    minLines: 1,
    keyPrefix: "ob-line",
  });

  const csvRowCount = useMemo(() => {
    const rawLines = csvContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (rawLines.length === 0) return 0;
    const first = rawLines[0].toLowerCase();
    return first.startsWith("code,") || first.startsWith("coa_code,")
      ? Math.max(0, rawLines.length - 1)
      : rawLines.length;
  }, [csvContent]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!postingDate) {
      feedback.setErrorMessage("Posting date is required.");
      return;
    }

    if (mode === "csv") {
      if (!csvContent.trim()) {
        feedback.setErrorMessage("Paste at least one CSV row to submit.");
        return;
      }

      await executeMutation(
        () =>
          submitOpeningBalance({
            branch_id: effectiveBranchId || undefined,
            posting_date: postingDate,
            description: description.trim() || undefined,
            csv_content: csvContent,
          }),
        {
          errorFallback: "Failed to submit opening balance.",
          onSuccess: () => {
            router.push("/finance/coa?submitted_opening_balance=1");
          },
        },
      );
      return;
    }

    const parsedEntries = ledger.lines.map((line) => ({
      coa_code: line.coa_code.trim(),
      debit: Number(line.debit) || 0,
      credit: Number(line.credit) || 0,
      memo: line.memo.trim() || undefined,
    }));

    if (parsedEntries.some((entry) => !entry.coa_code)) {
      feedback.setErrorMessage(
        "Select a COA account for every opening balance line.",
      );
      return;
    }

    if (parsedEntries.some((entry) => entry.debit <= 0 && entry.credit <= 0)) {
      feedback.setErrorMessage(
        "Each line must have a positive debit or credit amount.",
      );
      return;
    }

    if (parsedEntries.some((entry) => entry.debit > 0 && entry.credit > 0)) {
      feedback.setErrorMessage(
        "A line cannot have both debit and credit amounts simultaneously.",
      );
      return;
    }

    await executeMutation(
      () =>
        submitOpeningBalance({
          branch_id: effectiveBranchId || undefined,
          posting_date: postingDate,
          description: description.trim() || undefined,
          entries: parsedEntries,
        }),
      {
        errorFallback: "Failed to submit opening balance.",
        onSuccess: () => {
          router.push("/finance/coa?submitted_opening_balance=1");
        },
      },
    );
  }

  return {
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
  };
}
