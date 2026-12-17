"use client";

import type {
  ApprovalItemDto,
  ApprovalsIndexResponseDto,
  ApprovalTabKey,
  BulkApproveResultDto,
  PaginationMetaDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { getErpEchoHandle } from "@/lib/realtime/erpEchoClient";
import { resolveApprovalAccess } from "@/lib/workspace/ddnsNav";
import { bulkApproveItems, fetchApprovalsInbox } from "@/lib/workspace/workspaceClient";
import {
  buildApprovalInboxTabs,
  buildApprovalListFilter,
  isApprovalDateFilterTab,
  resolveApprovalDateRange,
} from "./approvalsInboxControls";
import { useApprovalsInboxFilters } from "./useApprovalsInboxFilters";

export type { ApprovalInboxFilterKey } from "./approvalsInboxControls";

export function useApprovalsInbox() {
  const { context, selectedScope: selectedBranchId } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const access = resolveApprovalAccess(context);
  const { isTa, isDeputy, isBm, hasApprovalsPerm, isApprover, defaultTab, navLabel } = access;
  const canViewBranchQueue = isTa || isBm || hasApprovalsPerm;

  const [data, setData] = useState<ApprovalsIndexResponseDto | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const detailDrawer = useOverlayTarget<ApprovalItemDto>();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkApproveResultDto | null>(null);
  const [devAuditorToken, setDevAuditorToken] = useState<string | null>(null);
  const { submitting: isPending, runMutation } = useErpMutation(feedback);

  const items = useMemo(() => data?.items ?? [], [data?.items]);

  const {
    activeTab, selectTab, page, perPage, setPage, setPerPage, search, setSearch, debouncedSearch,
    filterOptions, activeStatusFilter, setStatusFilter, sortOverride, activeSort, onToggleSort,
    showDateFilter, activeDatePreset, setDatePreset,
  } = useApprovalsInboxFilters({
    selectedBranchId, defaultTab, isTa, isDeputy, canViewBranchQueue,
    hasPayrollFinalGrant: Boolean(context?.deputy?.grant_payroll_final),
  });
  const { setErrorMessage, handleApiError, clearFeedback } = feedback;
  const sortKey = sortOverride?.sort;
  const sortDir = sortOverride?.dir;

  const listFilter = useMemo(
    () => buildApprovalListFilter({
      filterOptions, filterCounts: data?.filter_counts, search, setSearch,
      activeStatusFilter, setStatusFilter, items, activeDatePreset,
    }),
    [filterOptions, data?.filter_counts, search, setSearch, activeStatusFilter, setStatusFilter, items, activeDatePreset],
  );

  const loadInboxForTab = useCallback(
    async (tab: ApprovalTabKey, isCurrent?: () => boolean) => {
      const dateRange = isApprovalDateFilterTab(tab)
        ? resolveApprovalDateRange(activeDatePreset)
        : {};
      const res = await fetchApprovalsInbox({
        tab,
        branch_id: selectedBranchId,
        page,
        per_page: perPage,
        filter: activeStatusFilter,
        search: debouncedSearch,
        sort: sortKey,
        dir: sortDir,
        date_from: dateRange.date_from,
        date_to: dateRange.date_to,
      });
      if (isCurrent && !isCurrent()) return;
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMessage(null);
        const serverPage = res.data.pagination?.current_page;
        if (serverPage && serverPage !== page) {
          setPage(serverPage);
        }
      } else {
        handleApiError(res.data, "Failed to load the Approval Inbox.");
      }
    },
    [
      selectedBranchId, page, perPage, setPage, activeStatusFilter,
      debouncedSearch, sortKey, sortDir, activeDatePreset, setErrorMessage, handleApiError, setSelectedIds,
    ],
  );

  const fetchInbox = useCallback(
    async (isCurrent: () => boolean) => {
      await loadInboxForTab(activeTab, isCurrent);
    },
    [activeTab, loadInboxForTab],
  );

  const { loading, reload } = useErpAsyncLoad(fetchInbox);
  const reloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const tenantId = context?.tenant?.id ?? context?.user.tenant_id;
    const userId = context?.user.id;
    if (!tenantId || !userId) return;

    const handle = getErpEchoHandle();
    if (!handle) return;

    const canListenApprovals = isTa || isDeputy || isApprover || canViewBranchQueue;
    const subscribedChannels: string[] = [];

    const scheduleReload = () => {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
      reloadTimerRef.current = window.setTimeout(() => {
        reloadTimerRef.current = null;
        void reload();
      }, 250);
    };

    if (canListenApprovals) {
      const approvalsChannel = `tenant.${tenantId}.approvals`;
      subscribedChannels.push(approvalsChannel);
      handle.echo.private(approvalsChannel).listen("Approvals.ApprovalItemUpdatedEvent", scheduleReload);
    }

    const userChannel = `tenant.${tenantId}.user.${userId}`;
    subscribedChannels.push(userChannel);
    handle.echo.private(userChannel).listen("Approvals.ApprovalItemUpdatedEvent", scheduleReload);

    return () => {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
      for (const ch of subscribedChannels) {
        handle.echo.private(ch).stopListening("Approvals.ApprovalItemUpdatedEvent", scheduleReload);
        if (ch.endsWith(".approvals")) {
          handle.echo.leave(ch);
        }
      }
    };
  }, [context?.tenant?.id, context?.user.id, context?.user.tenant_id, isTa, isDeputy, isApprover, canViewBranchQueue, reload]);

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

  function handleBulkApprove() {
    if (!data) return;
    const chosen = items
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

  const tabs = buildApprovalInboxTabs({
    data,
    isTa,
    isDeputy,
    isApprover,
    canViewBranchQueue,
  });

  const selectedCount = useMemo(
    () => items.filter((item) => selectedIds[item.id]).length,
    [items, selectedIds],
  );

  const paginationMeta: PaginationMetaDto | null = data?.pagination ?? null;

  return {
    selectedBranchId,
    feedback,
    isTa,
    isDeputy,
    isApprover,
    navLabel,
    activeTab,
    selectTab,
    data,
    listFilter,
    activeSort,
    onToggleSort,
    showDateFilter,
    datePreset: activeDatePreset,
    setDatePreset,
    paginationMeta,
    onPageChange: setPage,
    onPerPageChange: setPerPage,
    loading,
    selectedIds,
    setSelectedIds,
    selectedCount,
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
