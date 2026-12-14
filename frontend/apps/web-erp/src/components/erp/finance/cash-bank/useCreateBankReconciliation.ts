"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  buildCreateBankReconciliationPayload,
  computeEstimatedDifference,
  createInitialStatementLine,
  evaluateReconciliationReadiness,
  parseBankStatementCsv,
  parseStatementAmount,
  summarizeStatementLines,
  validateBankReconciliationForm,
  type StatementLineDraft,
} from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createBankReconciliation,
  fetchCashBankOverview,
} from "@/lib/workspace/workspaceClient";

export type { StatementLineDraft };

export function useCreateBankReconciliation() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [accountId, setAccountId] = useState("");
  const [statementDate, setStatementDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endingBalance, setEndingBalance] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<StatementLineDraft[]>(() => [
    createInitialStatementLine(new Date().toISOString().slice(0, 10), "line-1"),
  ]);

  const loadAccounts = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCashBankOverview(branchScope.branchParam);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setAccounts(res.data.accounts);
      } else {
        handleApiError(res.data, "Failed to load Cash & Bank accounts.");
      }
    },
    [branchScope.branchParam, handleApiError],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadAccounts);

  const selectedAccount = useMemo(
    () => accounts.find((account) => account.id === accountId) ?? null,
    [accounts, accountId],
  );

  const parsedEndingBalance = useMemo(
    () => parseStatementAmount(endingBalance),
    [endingBalance],
  );

  const estimatedDifference = useMemo(
    () =>
      computeEstimatedDifference(
        selectedAccount?.balance ?? null,
        parsedEndingBalance,
      ),
    [selectedAccount, parsedEndingBalance],
  );

  const lineTotals = useMemo(() => summarizeStatementLines(lines), [lines]);

  const readiness = useMemo(
    () =>
      evaluateReconciliationReadiness({
        accountId,
        parsedEndingBalance,
        lineCount: lines.length,
        validLineCount: lineTotals.validCount,
      }),
    [accountId, parsedEndingBalance, lines.length, lineTotals.validCount],
  );

  const handleApplyBookBalance = useCallback(() => {
    if (!selectedAccount) return;
    setEndingBalance(String(selectedAccount.balance));
  }, [selectedAccount]);

  const handleAddLine = useCallback(() => {
    setLines((prev) => [
      ...prev,
      createInitialStatementLine(
        statementDate,
        `line-${Date.now()}-${prev.length + 1}`,
      ),
    ]);
  }, [statementDate]);

  const handleUpdateLine = useCallback(
    (key: string, patch: Partial<StatementLineDraft>) => {
      setLines((prev) =>
        prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
      );
    },
    [],
  );

  const handleRemoveLine = useCallback((key: string) => {
    setLines((prev) =>
      prev.length > 1 ? prev.filter((line) => line.key !== key) : prev,
    );
  }, []);

  const handleImportCsv = useCallback(
    async (file: File) => {
      feedback.clearFeedback();
      try {
        const text = await file.text();
        const parsed = parseBankStatementCsv(text, statementDate);
        if (parsed.error) {
          feedback.setErrorMessage(parsed.error);
          return;
        }

        setLines((prev) => {
          const isSingleBlankRow =
            prev.length === 1 &&
            !prev[0].description.trim() &&
            !prev[0].amount.trim() &&
            !prev[0].reference_no.trim();
          return isSingleBlankRow ? parsed.lines : [...prev, ...parsed.lines];
        });

        const skippedSuffix =
          parsed.skippedRows > 0
            ? ` (${parsed.skippedRows} invalid or empty row${parsed.skippedRows === 1 ? "" : "s"} skipped)`
            : "";
        feedback.setNotice(
          `Imported ${parsed.lines.length} statement line${parsed.lines.length === 1 ? "" : "s"} from ${file.name}${skippedSuffix}.`,
        );
      } catch {
        feedback.setErrorMessage("Failed to read the selected CSV file.");
      }
    },
    [feedback, statementDate],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateBankReconciliationForm({
      accountId,
      parsedEndingBalance,
      lines,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const payload = buildCreateBankReconciliationPayload({
      branchId: branchScope.branchParam ?? selectedAccount?.branch_id,
      accountId,
      statementDate,
      endingBalance: parsedEndingBalance as number,
      notes,
      lines,
    });

    await executeMutation(() => createBankReconciliation(payload), {
      errorFallback: "Failed to create bank reconciliation.",
      onSuccess: (res) => {
        const recNumber = res.data?.data.reconciliation_number ?? "Draft";
        router.push(
          `/finance/cash-bank?created_reconciliation=${encodeURIComponent(recNumber)}`,
        );
      },
    });
  }

  return {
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
  };
}
