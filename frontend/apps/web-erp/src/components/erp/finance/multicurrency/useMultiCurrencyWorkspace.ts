"use client";

import type {
  ExchangeRateRecord,
  FxRevaluationRunRecord,
  FxTransactionRecord,
  InterbranchConsolidationReportDto,
  MultiCurrencyOverviewDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import {
  type BookFxPositionInput,
  type PostFxRevaluationInput,
  useFxPositionActions,
} from "@/components/erp/finance/multicurrency/useFxPositionActions";
import {
  type SaveCurrencyInput,
  type SaveExchangeRateInput,
  useMultiCurrencyRatesActions,
} from "@/components/erp/finance/multicurrency/useMultiCurrencyRatesActions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchExchangeRates,
  fetchFxRevaluations,
  fetchFxTransactions,
  fetchInterbranchConsolidation,
  fetchMultiCurrencyOverview,
  fetchTenantCurrencies,
} from "@/lib/workspace/client/multiCurrencyClient";

export type {
  BookFxPositionInput,
  PostFxRevaluationInput,
  SaveCurrencyInput,
  SaveExchangeRateInput,
};

export type MultiCurrencyTab = "rates" | "fx" | "consolidation";

export interface BranchOption {
  id: string;
  name: string;
}

export function useMultiCurrencyWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { setErrorMessage, setNotice, clearFeedback } = feedback;

  const [tab, setTab] = useState<MultiCurrencyTab>("rates");
  const [overview, setOverview] = useState<MultiCurrencyOverviewDto | null>(
    null,
  );
  const [currencies, setCurrencies] = useState<TenantCurrencyRecord[]>([]);
  const [rates, setRates] = useState<ExchangeRateRecord[]>([]);
  const [transactions, setTransactions] = useState<FxTransactionRecord[]>([]);
  const [revaluations, setRevaluations] = useState<FxRevaluationRunRecord[]>(
    [],
  );
  const [consolidation, setConsolidation] =
    useState<InterbranchConsolidationReportDto | null>(null);

  const canMutate = canOperationalMutate(
    context,
    "finance.journal_create",
    "finance.reconcile_bank",
  );

  // Branch-locked roles (e.g. BRANCH_MANAGER) cannot access tenant-wide consolidation.
  const canViewConsolidation = Boolean(
    context &&
      (context.user.is_tenant_admin ||
        Boolean(context.deputy) ||
        !context.user.branch_id),
  );

  const branches = useMemo<BranchOption[]>(
    () =>
      (context?.organization.business_units ?? []).flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: b.name })),
      ),
    [context],
  );

  const foreignCurrencies = useMemo(
    () => currencies.filter((c) => !c.is_base),
    [currencies],
  );

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
      try {
        const [ov, cur, rt, tx, rv, co] = await Promise.all([
          fetchMultiCurrencyOverview(),
          fetchTenantCurrencies(),
          fetchExchangeRates(),
          fetchFxTransactions(branchParam),
          fetchFxRevaluations(branchParam),
          canViewConsolidation
            ? fetchInterbranchConsolidation({ currency: "IDR" })
            : Promise.resolve(null),
        ]);
        if (!isCurrent()) return;
        setOverview(ov);
        setCurrencies(cur);
        setRates(rt);
        setTransactions(tx);
        setRevaluations(rv);
        setConsolidation(co);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load Multi-Currency workspace.",
        );
      }
    },
    [branchParam, canViewConsolidation, setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadAll);

  const handleNotice = useCallback(
    (msg: string) => {
      setErrorMessage(null);
      setNotice(msg);
    },
    [setErrorMessage, setNotice],
  );

  const handleError = useCallback(
    (msg: string) => {
      setNotice(null);
      setErrorMessage(msg);
    },
    [setErrorMessage, setNotice],
  );

  const { submitting, runAction } = useErpAsyncAction(handleError);

  const handleRefresh = useCallback(async () => {
    clearFeedback();
    await reload();
  }, [clearFeedback, reload]);

  const rateActions = useMultiCurrencyRatesActions({
    runAction,
    handleNotice,
    handleError,
    reload,
  });

  const fxActions = useFxPositionActions({
    runAction,
    handleNotice,
    reload,
  });

  const activeTab: MultiCurrencyTab =
    tab === "consolidation" && !canViewConsolidation ? "rates" : tab;

  return {
    branchParam,
    feedback,
    activeTab,
    setTab,
    overview,
    currencies,
    foreignCurrencies,
    rates,
    transactions,
    revaluations,
    consolidation,
    canMutate,
    canViewConsolidation,
    branches,
    loading,
    submitting,
    reload,
    handleError,
    handleRefresh,
    ...rateActions,
    ...fxActions,
  };
}
