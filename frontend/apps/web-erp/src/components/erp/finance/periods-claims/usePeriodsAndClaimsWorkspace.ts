"use client";

import type {
  AccountingPeriodDto,
  EmployeeShortageClaimDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type { ApiResponse } from "@/lib/apiClient";
import {
  fetchAccountingPeriods,
  fetchShortageClaims,
  fetchTaxAmendments,
} from "@/lib/workspace/workspaceClient";

export type PeriodsAndClaimsTab = "PERIODS" | "SPT" | "CLAIMS";

const REDIRECT_PARAM_KEYS = ["created_spt"] as const;

const buildPeriodsRedirectBanner = createCreatedRedirectBannerBuilder(
  (createdSpt) => `Tax Amendment draft ${createdSpt} recorded.`,
  "created_spt",
);

function resolveCleanHref(searchParams: URLSearchParams): string {
  const tab = searchParams.get("tab");
  if (tab === "PERIODS" || tab === "SPT" || tab === "CLAIMS") {
    return `/finance/periods?tab=${tab}`;
  }
  return "/finance/periods";
}

function parseInitialTab(tabParam: string | null): PeriodsAndClaimsTab {
  if (tabParam === "SPT" || tabParam === "CLAIMS" || tabParam === "PERIODS") {
    return tabParam;
  }
  return "PERIODS";
}

export function usePeriodsAndClaimsWorkspace() {
  const searchParams = useSearchParams();
  const { context, branchParam, feedback, redirectBanner, submitting, runMutation } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildPeriodsRedirectBanner,
        keysToStrip: REDIRECT_PARAM_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<PeriodsAndClaimsTab>(() =>
    parseInitialTab(searchParams.get("tab")),
  );
  const [periods, setPeriods] = useState<AccountingPeriodDto[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxAmendmentRecordDto[]>([]);
  const [claims, setClaims] = useState<EmployeeShortageClaimDto[]>([]);

  const canDirectLock = canOperationalMutate(context, "finance.period_lock");
  const canRequestLock = canOperationalMutate(
    context,
    "finance.period_lock",
    "approvals.approve_level1",
  );
  const canEnsurePeriod = canOperationalMutate(
    context,
    "finance.period_lock",
    "finance.journal_create",
    "approvals.approve_level1",
  );
  const canCreateTaxAmendment = canOperationalMutate(
    context,
    "finance.reconcile_bank",
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [pRes, tRes, cRes] = await Promise.all([
        fetchAccountingPeriods(branchParam),
        fetchTaxAmendments(branchParam),
        fetchShortageClaims(branchParam),
      ]);
      if (!isCurrent()) return;
      if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
      else handleApiError(pRes.data, "Failed to load accounting periods.");
      if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
      if (cRes.ok && cRes.data) setClaims(cRes.data.data);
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
    redirectBanner,
    loading,
    submitting,
    periods,
    taxRecords,
    claims,
    canDirectLock,
    canRequestLock,
    canEnsurePeriod,
    canCreateTaxAmendment,
    openClaimsCount,
    runAction,
  };
}
