"use client";

import type {
  ApprovalItemDto,
  ApprovalsIndexResponseDto,
  ApprovalTabKey,
  BulkApproveResultDto,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { bulkApproveItems, fetchApprovalsInbox } from "@/lib/workspace/workspaceClient";

function parseApprovalTabParam(
  rawTab: string | null,
  fallback: ApprovalTabKey,
  allowedKeys: ReadonlySet<ApprovalTabKey>,
): ApprovalTabKey {
  if (rawTab && allowedKeys.has(rawTab as ApprovalTabKey)) {
    return rawTab as ApprovalTabKey;
  }
  return fallback;
}

export function useApprovalsInbox() {
  const router = useRouter();
  const { context, selectedScope: selectedBranchId } = useWorkspaceContext();
  const searchParams = useSearchParams();
  const feedback = useErpFeedback();
  const isTa = Boolean(context?.user.is_tenant_admin);
  const isDeputy = Boolean(context?.deputy);
  const isBm = Boolean(context?.user.roles.includes("BRANCH_MANAGER"));

  const defaultTab: ApprovalTabKey =
    isTa || isDeputy ? "needs_my_decision" : isBm ? "pending" : "my_submissions";
  const allowedTabs = new Set<ApprovalTabKey>([
    ...(isTa || isDeputy ? (["needs_my_decision"] as const) : []),
    ...(isTa || Boolean(context?.deputy?.grant_payroll_final) ? (["payroll_final"] as const) : []),
    ...(isTa || isBm ? (["pending", "escalated"] as const) : []),
    "my_submissions",
    "history",
  ]);
  const queryTabKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{ query: string; tab: ApprovalTabKey } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryTabKey
      ? tabOverride.tab
      : parseApprovalTabParam(searchParams.get("tab"), defaultTab, allowedTabs);
  const [data, setData] = useState<ApprovalsIndexResponseDto | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const detailDrawer = useOverlayTarget<ApprovalItemDto>();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkApproveResultDto | null>(null);
  const [devAuditorToken, setDevAuditorToken] = useState<string | null>(null);
  const { submitting: isPending, runMutation } = useErpMutation(feedback);

  const { setErrorMessage, handleApiError, clearFeedback } = feedback;

  const loadInboxForTab = useCallback(
    async (tab: ApprovalTabKey, isCurrent?: () => boolean) => {
      const res = await fetchApprovalsInbox({ tab, branch_id: selectedBranchId });
      if (isCurrent && !isCurrent()) return;
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMessage(null);
      } else {
        handleApiError(res.data, "Failed to load the Approval Inbox.");
      }
    },
    [selectedBranchId, setErrorMessage, handleApiError],
  );

  const fetchInbox = useCallback(
    async (isCurrent: () => boolean) => {
      await loadInboxForTab(activeTab, isCurrent);
    },
    [activeTab, loadInboxForTab],
  );

  const { loading, reload } = useErpAsyncLoad(fetchInbox);

  const loadInbox = useCallback(
    async (tabToLoad?: ApprovalTabKey) => {
      if (tabToLoad && tabToLoad !== activeTab) {
        await loadInboxForTab(tabToLoad);
        return;
      }
      await reload();
    },
    [activeTab, loadInboxForTab, reload],
  );

  function clearAllAlerts() {
    clearFeedback();
    setBulkSummary(null);
  }

  function selectTab(nextTab: ApprovalTabKey) {
    setTabOverride({ query: queryTabKey, tab: nextTab });
    router.replace(`/approvals?tab=${nextTab}`, { scroll: false });
  }

  function handleBulkApprove() {
    if (!data) return;
    const chosen = data.items
      .filter((item) => selectedIds[item.id])
      .map((item) => ({ id: item.id, version: item.version }));
    if (chosen.length === 0) return;

    void runMutation(() => bulkApproveItems({ items: chosen }), {
      errorFallback: "Failed to execute Bulk Approve.",
      onBefore: () => setBulkSummary(null),
      onSuccess: async (res) => {
        setBulkSummary(res.data);
        await loadInbox(activeTab);
      },
    });
  }

  const tabs: Array<{ key: ApprovalTabKey; label: string; count?: number; visible: boolean }> = [
    { key: "needs_my_decision", label: "Needs my decision", count: data?.counts.needs_my_decision, visible: isTa || isDeputy },
    { key: "payroll_final", label: "Payroll final", count: data?.counts.payroll_final, visible: isTa || Boolean(data?.can_access_payroll_final) },
    { key: "pending", label: "Pending (Branch)", count: data?.counts.pending, visible: isTa || isBm },
    { key: "escalated", label: "Escalated", count: data?.counts.escalated, visible: isTa || isBm },
    { key: "my_submissions", label: "My Submissions", count: data?.counts.my_submissions, visible: true },
    { key: "history", label: "History", visible: true },
  ];

  return {
    selectedBranchId,
    feedback,
    isTa,
    isDeputy,
    activeTab,
    selectTab,
    data,
    loading,
    selectedIds,
    setSelectedIds,
    selectedCount: Object.values(selectedIds).filter(Boolean).length,
    detailDrawer,
    showSubmitModal,
    setShowSubmitModal,
    bulkSummary,
    devAuditorToken,
    setDevAuditorToken,
    isPending,
    loadInbox,
    clearAllAlerts,
    handleBulkApprove,
    tabs,
  };
}
