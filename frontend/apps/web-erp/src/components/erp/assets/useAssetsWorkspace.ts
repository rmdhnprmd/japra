"use client";

import type {
  AssetDepreciationPreviewResponse,
  AssetDisposalRecord,
  AssetFiscalReconciliationResponse,
  AssetMaintenanceTicketRecord,
  AssetsOverviewResponse,
  AssetTagPayload,
  FixedAssetDetailResponse,
  FixedAssetRecord,
} from "@japra/api-contract";
import { useCallback, useRef, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import type { ApiResponse } from "@/lib/apiClient";
import {
  downloadFiscalReconciliationCsv,
  fetchAssetsOverview,
  fetchFiscalReconciliation,
  fetchFixedAssetDetail,
  scanAssetByTag,
} from "@/lib/workspace/client/assetsClient";
import { fetchDepreciationPreview } from "@/lib/workspace/client/assetsLifecycleClient";
import { hasAddonAccess } from "@/lib/workspace/ddnsNav";
import { useAssetMutations } from "./useAssetMutations";

export type AssetWorkspaceTab = "register" | "maintenance" | "depreciation" | "disposal";

export function useAssetsWorkspace() {
  const { context, selectedScope, branchParam, feedback, submitting, executeMutation } =
    useErpWorkspaceBootstrap();
  const { setErrorMessage, setNotice, clearFeedback } = feedback;

  const [tab, setTab] = useState<AssetWorkspaceTab>("register");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [depPeriod, setDepPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [fiscalYear, setFiscalYear] = useState(() => new Date().getFullYear());
  const [fiscalRecon, setFiscalRecon] = useState<AssetFiscalReconciliationResponse | null>(null);
  const [unitsByAsset, setUnitsByAsset] = useState<Record<string, number>>({});
  const [moduleLocked, setModuleLocked] = useState(false);

  const [overview, setOverview] = useState<AssetsOverviewResponse | null>(null);
  const [depPreview, setDepPreview] = useState<AssetDepreciationPreviewResponse | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const selectedAssetIdRef = useRef<string | null>(null);
  const [detail, setDetail] = useState<FixedAssetDetailResponse | null>(null);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [tagTarget, setTagTarget] = useState<AssetTagPayload | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [completeTicketTarget, setCompleteTicketTarget] = useState<AssetMaintenanceTicketRecord | null>(null);
  const [disposalAssetTarget, setDisposalAssetTarget] = useState<FixedAssetRecord | null>(null);
  const [verifyDisposalTarget, setVerifyDisposalTarget] = useState<AssetDisposalRecord | null>(null);

  const addonEnabled = hasAddonAccess(context, selectedScope, "ASSET_MAINTENANCE") && !moduleLocked;
  const readOnly = context?.tenant?.status === "SUSPENDED_READ_ONLY";
  const isTrialTa = Boolean(context?.user.is_tenant_admin && context?.tenant?.status === "TRIAL");
  const canManage = canOperationalMutate(context, "assets.manage");
  const canVerifyDep = canOperationalMutate(context, "assets.verify_depreciation");
  const canApproveTier1 = !readOnly && hasWorkspacePermission(context, "approvals.approve_level1");
  const canApproveTier2 = !readOnly && hasWorkspacePermission(context, "approvals.approve_executive");

  const loadWorkspace = useCallback(
    async (isCurrent: () => boolean) => {
      if (!context) return;
      if (!hasAddonAccess(context, selectedScope, "ASSET_MAINTENANCE")) {
        setOverview(null);
        setDepPreview(null);
        setDetail(null);
        return;
      }
      setErrorMessage(null);

      const [ovRes, prevRes, reconRes] = await Promise.all([
        fetchAssetsOverview({
          branch_id: branchParam,
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          q: search.trim() || undefined,
        }),
        fetchDepreciationPreview({
          branch_id: branchParam,
          period_year_month: depPeriod,
        }),
        fetchFiscalReconciliation({
          branch_id: branchParam,
          fiscal_year: fiscalYear,
        }),
      ]);
      if (!isCurrent()) return;

      if (!ovRes.ok) {
        const errCode = (ovRes.data as { error?: string })?.error;
        if (ovRes.status === 403 && errCode === "MODULE_NOT_IN_PLAN") {
          setModuleLocked(true);
          return;
        }
        setErrorMessage((ovRes.data as { message?: string })?.message ?? "Failed to load Asset & Maintenance.");
        return;
      }

      setModuleLocked(false);
      setOverview(ovRes.data);
      setDepPreview(prevRes.ok ? prevRes.data : null);
      setFiscalRecon(reconRes.ok ? reconRes.data : null);

      const currentId = selectedAssetIdRef.current;
      const targetId =
        (currentId && ovRes.data.assets.some((a) => a.id === currentId)
          ? currentId
          : ovRes.data.assets[0]?.id) ?? null;
      selectedAssetIdRef.current = targetId;
      setSelectedAssetId(targetId);

      if (targetId) {
        const dRes = await fetchFixedAssetDetail(targetId);
        if (!isCurrent()) return;
        setDetail(dRes.ok ? dRes.data : null);
      } else {
        setDetail(null);
      }
    },
    [branchParam, categoryFilter, context, depPeriod, fiscalYear, search, selectedScope, setErrorMessage, statusFilter],
  );

  const exportFiscalCsv = useCallback(async () => {
    const res = await downloadFiscalReconciliationCsv({
      branch_id: branchParam,
      fiscal_year: fiscalYear,
    });
    if (!res.ok) {
      setErrorMessage(res.error ?? "Failed to export fiscal depreciation CSV.");
    }
  }, [branchParam, fiscalYear, setErrorMessage]);

  const { loading, reload } = useErpAsyncLoad(loadWorkspace);

  const selectAsset = useCallback(async (assetId: string) => {
    selectedAssetIdRef.current = assetId;
    setSelectedAssetId(assetId);
    const res = await fetchFixedAssetDetail(assetId);
    if (res.ok) setDetail(res.data);
  }, []);

  const scanByTag = useCallback(
    async (tagCode: string) => {
      if (!tagCode.trim()) return;
      clearFeedback();
      const res = await scanAssetByTag(tagCode, branchParam);
      if (!res.ok) {
        setErrorMessage((res.data as { message?: string })?.message ?? "Asset tag / code not found.");
        return;
      }
      selectedAssetIdRef.current = res.data.asset.id;
      setSelectedAssetId(res.data.asset.id);
      setDetail(res.data);
      setNotice(`Scanned ${res.data.asset.asset_code} (${res.data.asset.asset_tag}).`);
    },
    [branchParam, clearFeedback, setErrorMessage, setNotice],
  );

  const runAction = useCallback(
    async <T>(action: () => Promise<ApiResponse<T>>, okMsg: string) => {
      let succeeded = false;
      await executeMutation(action, {
        errorFallback: "Asset operation failed.",
        onSuccess: async () => {
          succeeded = true;
          setNotice(okMsg);
          await reload();
        },
      });
      return succeeded;
    },
    [executeMutation, reload, setNotice],
  );

  const mutations = useAssetMutations(runAction, branchParam);

  return {
    context, selectedScope, branchParam, feedback, clearFeedback, submitting, loading, reload,
    addonEnabled, readOnly, isTrialTa, canManage, canVerifyDep, canApproveTier1, canApproveTier2,
    tab, setTab, search, setSearch, statusFilter, setStatusFilter, categoryFilter, setCategoryFilter,
    depPeriod, setDepPeriod, fiscalYear, setFiscalYear, fiscalRecon, unitsByAsset, setUnitsByAsset, exportFiscalCsv,
    overview, depPreview, selectedAssetId, detail, selectAsset, scanByTag,
    registerOpen, setRegisterOpen, tagTarget, setTagTarget, scheduleOpen, setScheduleOpen,
    ticketOpen, setTicketOpen, completeTicketTarget, setCompleteTicketTarget,
    disposalAssetTarget, setDisposalAssetTarget, verifyDisposalTarget, setVerifyDisposalTarget,
    ...mutations,
  };
}
