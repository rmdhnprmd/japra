"use client";

import type {
  PosAnomalyAuditDto,
  PosDeviceDto,
  PosOpnameReviewDto,
  PosOrderDto,
  PosQuarantinedBatchDto,
  PosRefundDto,
  PosShiftDto,
  PosSyncBatchSummaryDto,
  PosSyncFailedItemDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import type { ApiResponse } from "@/lib/apiClient";
import {
  fetchPosAnomalies,
  fetchPosDevices,
  fetchPosOpnameReviews,
  fetchPosOrders,
  fetchPosQuarantinedBatches,
  fetchPosRefunds,
  fetchPosShifts,
  fetchPosSyncInbox,
  issuePosHandoffTicket,
} from "@/lib/workspace/workspaceClient";
import { usePosWorkspaceTabs } from "./usePosWorkspaceTabs";

export type { PosTabKey } from "./usePosWorkspaceTabs";

export function usePosWorkspaceData() {
  const { context, selectedScope, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;
  const {
    isHardSuspended,
    isTa,
    isTrial,
    canAccessDevicesTab,
    canAccessAnomaliesTab,
    activeTab,
    handleTabChange,
  } = usePosWorkspaceTabs(context, selectedScope);

  const [devices, setDevices] = useState<PosDeviceDto[]>([]);
  const [devicesMeta, setDevicesMeta] = useState<{
    max_pos_devices_per_branch: number | null;
    subscription_tier: string;
    xendit_enabled: boolean;
  } | null>(null);
  const [batches, setBatches] = useState<PosSyncBatchSummaryDto[]>([]);
  const [failedItems, setFailedItems] = useState<PosSyncFailedItemDto[]>([]);
  const [anomalies, setAnomalies] = useState<PosAnomalyAuditDto[]>([]);
  const [opnameReviews, setOpnameReviews] = useState<PosOpnameReviewDto[]>([]);
  const [quarantinedBatches, setQuarantinedBatches] = useState<PosQuarantinedBatchDto[]>([]);
  const [shifts, setShifts] = useState<PosShiftDto[]>([]);
  const [orders, setOrders] = useState<PosOrderDto[]>([]);
  const [refunds, setRefunds] = useState<PosRefundDto[]>([]);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      if (!context) return;
      const devPromise = fetchPosDevices(branchParam);
      const quarPromise = fetchPosQuarantinedBatches(branchParam);

      if (isHardSuspended) {
        const [devRes, quarRes] = await Promise.all([devPromise, quarPromise]);
        if (!isCurrent()) return;
        if (devRes.ok) {
          setDevices(devRes.data.data ?? []);
          setDevicesMeta(devRes.data.meta ?? null);
        }
        if (quarRes.ok) setQuarantinedBatches(quarRes.data.data ?? []);
        return;
      }

      const [devRes, syncRes, anomRes, opRes, quarRes, shiftRes, orderRes, refRes] =
        await Promise.all([
          devPromise,
          fetchPosSyncInbox(branchParam),
          fetchPosAnomalies(branchParam),
          fetchPosOpnameReviews(branchParam),
          quarPromise,
          fetchPosShifts(branchParam),
          fetchPosOrders({ branch_id: branchParam }),
          fetchPosRefunds(branchParam),
        ]);
      if (!isCurrent()) return;

      if (devRes.ok) {
        setDevices(devRes.data.data ?? []);
        setDevicesMeta(devRes.data.meta ?? null);
      } else {
        handleApiError(devRes.data, "Failed to load POS terminals.");
      }
      if (syncRes.ok) {
        setBatches(syncRes.data.data?.batches ?? []);
        setFailedItems(syncRes.data.data?.failed_items ?? []);
      }
      if (anomRes.ok) setAnomalies(anomRes.data.data ?? []);
      if (opRes.ok) setOpnameReviews(opRes.data.data ?? []);
      if (quarRes.ok) setQuarantinedBatches(quarRes.data.data ?? []);
      if (shiftRes.ok) setShifts(shiftRes.data.data ?? []);
      if (orderRes.ok) setOrders(orderRes.data.data ?? []);
      if (refRes.ok) setRefunds(refRes.data.data ?? []);
    },
    [branchParam, context, handleApiError, isHardSuspended],
  );

  const { loading, reload } = useErpAsyncLoad(loadAll);

  const canManageDevices = hasWorkspacePermission(context, "pos.manage_shifts");
  const canResolveSync = hasWorkspacePermission(context, "pos.manage_shifts", "pos.reconcile_quarantine");
  const canReconcileQuarantine = hasWorkspacePermission(context, "pos.reconcile_quarantine", "pos.manage_shifts");
  const canReconcileOpname = hasWorkspacePermission(context, "inventory.reconcile_offline", "pos.manage_shifts");
  const canSubmitRefund =
    hasWorkspacePermission(context, "pos.manage_shifts", "sales.create_order") && (!isTa || isTrial);

  const openFailedCount = failedItems.filter((i) => i.item_status === "FAILED_PENDING" || i.item_status === "RESUBMITTED").length;
  const openAnomalyCount = anomalies.filter((a) => a.status === "PENDING_AUDIT").length;
  const openQuarantineCount =
    quarantinedBatches.filter((q) => q.status === "PENDING_REVIEW").length +
    opnameReviews.filter((r) => r.status === "PENDING_REVIEW").length;

  async function handleLaunchPwa() {
    await runMutation(() => issuePosHandoffTicket(), {
      errorFallback: "Failed to create 60-second POS handoff ticket.",
      onSuccess: (res) => {
        const url = res.data.redirect_url;
        setRevealedSecret(`60-second handoff ready: ${url}`);
        if (typeof window !== "undefined") window.open(url, "_blank", "noopener,noreferrer");
      },
    });
  }

  const execAndReload = useCallback(
    async <TData,>(
      action: () => Promise<ApiResponse<TData>>,
      errorFallback: string,
      getNotice: (res: ApiResponse<TData>) => string,
      onDone?: (res: ApiResponse<TData>) => void,
    ): Promise<boolean> => {
      return runMutation(action, {
        errorFallback,
        onSuccess: async (res) => {
          onDone?.(res);
          feedback.setNotice(getNotice(res));
          await reload();
        },
      });
    },
    [feedback, reload, runMutation],
  );

  return {
    isHardSuspended, isTa, isTrial, canAccessDevicesTab, canAccessAnomaliesTab, activeTab, handleTabChange,
    feedback, submitting, runMutation, execAndReload, devices, devicesMeta, batches, failedItems, anomalies, opnameReviews,
    quarantinedBatches, shifts, orders, refunds, revealedSecret, setRevealedSecret, branchParam, loading, reload,
    canManageDevices, canResolveSync, canReconcileQuarantine, canReconcileOpname, canSubmitRefund,
    openFailedCount, openAnomalyCount, openQuarantineCount, handleLaunchPwa,
  };
}

export type PosWorkspaceData = ReturnType<typeof usePosWorkspaceData>;
