"use client";

import type {
  AccountingPeriodDto,
  CashBankAccountDto,
  EmployeeShortageClaimDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { canOperationalMutate, hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import type { ApiResponse } from "@/lib/apiClient";
import {
  fetchAccountingPeriods,
  fetchCashBankOverview,
  fetchShortageClaims,
  fetchTaxAmendments,
} from "@/lib/workspace/workspaceClient";

export type PeriodsAndClaimsTab = "PERIODS" | "SPT" | "CLAIMS";

export function usePeriodsAndClaimsWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<PeriodsAndClaimsTab>("PERIODS");
  const [periods, setPeriods] = useState<AccountingPeriodDto[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxAmendmentRecordDto[]>([]);
  const [claims, setClaims] = useState<EmployeeShortageClaimDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const canLock = hasWorkspacePermission(context, "finance.period_lock");
  const canEnsurePeriod = canOperationalMutate(
    context,
    "finance.period_lock",
    "finance.journal_create",
    "approvals.approve_level1",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [pRes, tRes, cRes, cbRes] = await Promise.all([
        fetchAccountingPeriods(branchParam),
        fetchTaxAmendments(branchParam),
        fetchShortageClaims(branchParam),
        fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
      else handleApiError(pRes.data, "Failed to load accounting periods.");
      if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
      if (cRes.ok && cRes.data) setClaims(cRes.data.data);
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const runAction = useCallback(
    async <T,>(
      fn: () => Promise<ApiResponse<T>>,
      okMsg: string | ((d: T | null) => string),
    ) => {
      await runMutation(fn, {
        errorFallback: "Operation failed.",
        ...(typeof okMsg === "string" ? { successNotice: okMsg } : {}),
        onSuccess: async (res) => {
          if (typeof okMsg === "function") {
            feedback.setNotice(okMsg(res.data ?? null));
          }
          await reload();
        },
      });
    },
    [feedback, reload, runMutation],
  );

  const openClaimsCount = claims.filter(
    (c) => c.status !== "FULLY_SETTLED" && c.status !== "WRITTEN_OFF",
  ).length;

  return {
    tab,
    setTab,
    branchParam,
    feedback,
    loading,
    submitting,
    periods,
    taxRecords,
    claims,
    accounts,
    canLock,
    canEnsurePeriod,
    openClaimsCount,
    runAction,
  };
}
