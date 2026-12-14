"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import {
  OPENING_BALANCE_CSV_SAMPLE,
  OPENING_BALANCE_MIN_LINES,
  type OpeningBalanceInputMode,
  buildSubmitOpeningBalancePayload,
  countOpeningBalanceCsvRows,
  evaluateOpeningBalanceReadiness,
  validateOpeningBalanceForm,
} from "@/components/erp/finance/coa/openingBalanceFormUtils";
import {
  useFinanceCoaOptions,
  useFinanceLedgerLines,
} from "@/components/erp/finance/useFinanceLedgerLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { submitOpeningBalance } from "@/lib/workspace/workspaceClient";

export type { OpeningBalanceInputMode };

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
    initialCount: OPENING_BALANCE_MIN_LINES,
    minLines: OPENING_BALANCE_MIN_LINES,
    keyPrefix: "ob-line",
  });

  const selectedBranch = useMemo(
    () =>
      branchScope.activeBranches.find(
        (branch) => branch.id === branchScope.effectiveBranchId,
      ) ?? null,
    [branchScope.activeBranches, branchScope.effectiveBranchId],
  );

  const csvRowCount = useMemo(
    () => countOpeningBalanceCsvRows(csvContent),
    [csvContent],
  );

  const readiness = useMemo(
    () =>
      evaluateOpeningBalanceReadiness({
        mode,
        postingDate,
        lines: ledger.lines,
        csvRowCount,
      }),
    [mode, postingDate, ledger.lines, csvRowCount],
  );

  const handleLoadCsvSample = useCallback(() => {
    setCsvContent(OPENING_BALANCE_CSV_SAMPLE);
  }, []);

  const handleClearCsv = useCallback(() => {
    setCsvContent("");
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateOpeningBalanceForm({
      mode,
      postingDate,
      lines: ledger.lines,
      csvContent,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const payload = buildSubmitOpeningBalancePayload({
      mode,
      branchId: effectiveBranchId,
      postingDate,
      description,
      lines: ledger.lines,
      csvContent,
    });

    await executeMutation(() => submitOpeningBalance(payload), {
      errorFallback: "Failed to submit opening balance.",
      onSuccess: () => {
        router.push(`${COA_ROUTES.list}?submitted_opening_balance=1`);
      },
    });
  }

  return {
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
  };
}
