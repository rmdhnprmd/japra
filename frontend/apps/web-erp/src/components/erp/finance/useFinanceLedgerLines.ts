"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { fetchCoaAccounts } from "@/lib/workspace/workspaceClient";

export interface FinanceLedgerLineDraft {
  key: string;
  coa_code: string;
  debit: string;
  credit: string;
  memo: string;
  project_id?: string;
}

export interface FinanceLedgerTotals {
  debit: number;
  credit: number;
  difference: number;
  offsetAmount: number;
  offsetSide: "CREDIT" | "DEBIT" | "BALANCED";
  isBalanced: boolean;
  distinctCoaCount: number;
}

export function createEmptyLedgerLine(
  prefix: string,
  suffix: string | number,
): FinanceLedgerLineDraft {
  return {
    key: `${prefix}-${suffix}`,
    coa_code: "",
    debit: "",
    credit: "",
    memo: "",
    project_id: "",
  };
}

export function useFinanceCoaOptions(
  effectiveBranchId: string | undefined,
  handleApiError: (payload: unknown, fallback: string) => void,
) {
  const [coas, setCoas] = useState<CoaAccountDto[]>([]);

  const loadCoas = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchCoaAccounts({
        branch_id: effectiveBranchId,
        active_only: true,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setCoas(res.data.data.filter((account) => account.is_active !== false));
      } else {
        handleApiError(res.data, "Failed to load Chart of Accounts.");
      }
    },
    [effectiveBranchId, handleApiError],
  );

  const { loading } = useErpAsyncLoad(loadCoas);

  return { coas, loading };
}

interface UseFinanceLedgerLinesOptions {
  initialCount: number;
  minLines: number;
  keyPrefix: string;
}

export function useFinanceLedgerLines({
  initialCount,
  minLines,
  keyPrefix,
}: UseFinanceLedgerLinesOptions) {
  const [lines, setLines] = useState<FinanceLedgerLineDraft[]>(() =>
    Array.from({ length: initialCount }, (_, idx) =>
      createEmptyLedgerLine(keyPrefix, idx + 1),
    ),
  );

  const totals = useMemo<FinanceLedgerTotals>(() => {
    let debit = 0;
    let credit = 0;
    const distinctCoas = new Set<string>();

    for (const line of lines) {
      debit += Number(line.debit) || 0;
      credit += Number(line.credit) || 0;
      if (line.coa_code) {
        distinctCoas.add(line.coa_code);
      }
    }

    const offset = debit - credit;
    const difference = Math.abs(offset);
    return {
      debit,
      credit,
      difference,
      offsetAmount: difference,
      offsetSide: offset > 0 ? "CREDIT" : offset < 0 ? "DEBIT" : "BALANCED",
      isBalanced: debit > 0 && credit > 0 && difference < 0.01,
      distinctCoaCount: distinctCoas.size,
    };
  }, [lines]);

  const addLine = useCallback(() => {
    setLines((prev) => [
      ...prev,
      createEmptyLedgerLine(keyPrefix, `${Date.now()}-${prev.length + 1}`),
    ]);
  }, [keyPrefix]);

  const updateLine = useCallback(
    (key: string, patch: Partial<FinanceLedgerLineDraft>) => {
      setLines((prev) =>
        prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
      );
    },
    [],
  );

  const handleDebitChange = useCallback(
    (key: string, value: string) => {
      const numeric = Number(value) || 0;
      updateLine(key, {
        debit: value,
        ...(numeric > 0 ? { credit: "" } : {}),
      });
    },
    [updateLine],
  );

  const handleCreditChange = useCallback(
    (key: string, value: string) => {
      const numeric = Number(value) || 0;
      updateLine(key, {
        credit: value,
        ...(numeric > 0 ? { debit: "" } : {}),
      });
    },
    [updateLine],
  );

  const removeLine = useCallback(
    (key: string) => {
      setLines((prev) =>
        prev.length > minLines ? prev.filter((line) => line.key !== key) : prev,
      );
    },
    [minLines],
  );

  const replaceLines = useCallback(
    (nextLines: FinanceLedgerLineDraft[]) => {
      setLines(
        nextLines.length >= minLines
          ? nextLines
          : [
              ...nextLines,
              ...Array.from({ length: minLines - nextLines.length }, (_, idx) =>
                createEmptyLedgerLine(keyPrefix, `pad-${Date.now()}-${idx}`),
              ),
            ],
      );
    },
    [keyPrefix, minLines],
  );

  return {
    lines,
    totals,
    addLine,
    updateLine,
    handleDebitChange,
    handleCreditChange,
    removeLine,
    replaceLines,
  };
}
