"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  createBankReconciliation,
  fetchCashBankOverview,
} from "@/lib/workspace/workspaceClient";

export interface StatementLineDraft {
  key: string;
  line_date: string;
  reference_no: string;
  description: string;
  amount: string;
  direction: "DEBIT" | "CREDIT";
}

function createInitialLine(date: string, key: string): StatementLineDraft {
  return {
    key,
    line_date: date,
    reference_no: "",
    description: "",
    amount: "",
    direction: "DEBIT",
  };
}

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
    createInitialLine(new Date().toISOString().slice(0, 10), "line-1"),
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

  const parsedEndingBalance =
    endingBalance.trim() === "" ? null : Number(endingBalance);
  const estimatedDifference =
    selectedAccount &&
    parsedEndingBalance !== null &&
    !Number.isNaN(parsedEndingBalance)
      ? parsedEndingBalance - selectedAccount.balance
      : null;

  const lineTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const line of lines) {
      const amt = Number(line.amount) || 0;
      if (line.direction === "DEBIT") debit += amt;
      else credit += amt;
    }
    return { debit, credit };
  }, [lines]);

  function handleAddLine() {
    setLines((prev) => [
      ...prev,
      createInitialLine(statementDate, `line-${Date.now()}-${prev.length + 1}`),
    ]);
  }

  function handleUpdateLine(key: string, patch: Partial<StatementLineDraft>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function handleRemoveLine(key: string) {
    setLines((prev) =>
      prev.length > 1 ? prev.filter((line) => line.key !== key) : prev,
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!accountId) {
      feedback.setErrorMessage("Please select a Cash or Bank account.");
      return;
    }

    if (parsedEndingBalance === null || Number.isNaN(parsedEndingBalance)) {
      feedback.setErrorMessage("Statement ending balance is required.");
      return;
    }

    const preparedLines = lines.map((line) => ({
      line_date: line.line_date || statementDate,
      reference_no: line.reference_no.trim() || undefined,
      description: line.description.trim(),
      amount: Number(line.amount),
      direction: line.direction,
    }));

    const invalidLine = preparedLines.find(
      (line) => !line.description || Number.isNaN(line.amount) || line.amount <= 0,
    );
    if (invalidLine) {
      feedback.setErrorMessage(
        "Each statement line must have a description and an amount greater than 0.",
      );
      return;
    }

    await executeMutation(
      () =>
        createBankReconciliation({
          branch_id: branchScope.branchParam ?? selectedAccount?.branch_id,
          cash_bank_account_id: accountId,
          statement_date: statementDate,
          statement_ending_balance: parsedEndingBalance,
          notes: notes.trim() || undefined,
          lines: preparedLines,
        }),
      {
        errorFallback: "Failed to create bank reconciliation.",
        onSuccess: (res) => {
          const recNumber = res.data?.data.reconciliation_number ?? "Draft";
          router.push(
            `/finance/cash-bank?created_reconciliation=${encodeURIComponent(recNumber)}`,
          );
        },
      },
    );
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
    handleAddLine,
    handleUpdateLine,
    handleRemoveLine,
    handleSubmit,
  };
}
