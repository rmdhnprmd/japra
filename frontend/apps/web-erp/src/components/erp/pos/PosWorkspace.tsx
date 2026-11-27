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
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import {
  hasWorkspacePermission,
  resolveBranchParam,
} from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { isPosSupervisoryDeviceManager } from "@/lib/workspace/ddnsNav";
import {
  fetchPosAnomalies,
  fetchPosDevices,
  fetchPosOpnameReviews,
  fetchPosOrders,
  fetchPosQuarantinedBatches,
  fetchPosRefunds,
  fetchPosShifts,
  fetchPosSyncInbox,
  forceClosePosDeviceShift,
  forceDecommissionPosDevice,
  importPosBackup,
  issuePosHandoffTicket,
  pairPosDevice,
  provisionPosSandbox,
  reconcilePosQuarantinedBatch,
  resolvePosAnomaly,
  resolvePosOpnameReview,
  resolvePosSyncFailedItem,
  rotatePosDeviceEoek,
  submitPosCrossShiftRefund,
} from "@/lib/workspace/workspaceClient";
import { PosAnomalyAuditsPanel } from "./PosAnomalyAuditsPanel";
import { PosDevicesPanel } from "./PosDevicesPanel";
import { PosOrdersAndRefundsPanel } from "./PosOrdersAndRefundsPanel";
import { PosQuarantineAndOpnamePanel } from "./PosQuarantineAndOpnamePanel";
import { PosSyncResolutionPanel } from "./PosSyncResolutionPanel";

type PosTabKey = "devices" | "sync" | "anomalies" | "quarantine" | "orders";

function parseInitialTab(
  rawTab: string | null,
  isHardSuspended: boolean,
  canAccessDevicesTab: boolean,
  canAccessAnomaliesTab: boolean,
  preferOrdersDefault: boolean,
): PosTabKey {
  if (isHardSuspended) return "quarantine";
  if (rawTab === "sync" || rawTab === "quarantine" || rawTab === "orders") {
    return rawTab;
  }
  if (rawTab === "anomalies" && canAccessAnomaliesTab) {
    return "anomalies";
  }
  if (rawTab === "devices" && canAccessDevicesTab) {
    return "devices";
  }
  if (!canAccessDevicesTab || preferOrdersDefault) {
    return "orders";
  }
  return "devices";
}

export function PosWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isHardSuspended =
    (context?.tenant?.status ?? "").toUpperCase() === "HARD_SUSPENDED";
  const isTa = Boolean(context?.user.is_tenant_admin);
  const isTrial = (context?.tenant?.status ?? "").toUpperCase() === "TRIAL";
  const isDeviceSupervisor = isPosSupervisoryDeviceManager(context, selectedScope);
  const canAccessDevicesTab = isTa || isDeviceSupervisor;
  const canAccessAnomaliesTab = isTa || isDeviceSupervisor;
  const preferOrdersDefault = isTa && !isDeviceSupervisor;
  const queryKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{
    query: string;
    tab: PosTabKey;
  } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryKey
      ? tabOverride.tab
      : parseInitialTab(
          searchParams.get("tab"),
          isHardSuspended,
          canAccessDevicesTab,
          canAccessAnomaliesTab,
          preferOrdersDefault,
        );

  const defaultTab: PosTabKey = isHardSuspended
    ? "quarantine"
    : !canAccessDevicesTab || preferOrdersDefault
      ? "orders"
      : "devices";

  function handleTabChange(nextTab: PosTabKey) {
    setTabOverride({ query: queryKey, tab: nextTab });
    const nextParams = new URLSearchParams(queryKey);
    if (nextTab === defaultTab) {
      nextParams.delete("tab");
    } else {
      nextParams.set("tab", nextTab);
    }
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
      scroll: false,
    });
  }

  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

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
  const [quarantinedBatches, setQuarantinedBatches] = useState<
    PosQuarantinedBatchDto[]
  >([]);
  const [shifts, setShifts] = useState<PosShiftDto[]>([]);
  const [orders, setOrders] = useState<PosOrderDto[]>([]);
  const [refunds, setRefunds] = useState<PosRefundDto[]>([]);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const branchParam = useMemo(
    () => resolveBranchParam(selectedScope),
    [selectedScope],
  );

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

      const [
        devRes,
        syncRes,
        anomRes,
        opRes,
        quarRes,
        shiftRes,
        orderRes,
        refRes,
      ] = await Promise.all([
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
        handleApiError(
          devRes.data,
          "Failed to load POS terminals.",
        );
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
  const canResolveSync = hasWorkspacePermission(
    context,
    "pos.manage_shifts",
    "pos.reconcile_quarantine",
  );
  const canReconcileQuarantine = hasWorkspacePermission(
    context,
    "pos.reconcile_quarantine",
    "pos.manage_shifts",
  );
  const canReconcileOpname = hasWorkspacePermission(
    context,
    "inventory.reconcile_offline",
    "pos.manage_shifts",
  );
  const canSubmitRefund =
    hasWorkspacePermission(
      context,
      "pos.manage_shifts",
      "sales.create_order",
    ) &&
    (!isTa || isTrial);

  const openFailedCount = failedItems.filter(
    (i) =>
      i.item_status === "FAILED_PENDING" || i.item_status === "RESUBMITTED",
  ).length;
  const openAnomalyCount = anomalies.filter(
    (a) => a.status === "PENDING_AUDIT",
  ).length;
  const openQuarantineCount =
    quarantinedBatches.filter((q) => q.status === "PENDING_REVIEW").length +
    opnameReviews.filter((r) => r.status === "PENDING_REVIEW").length;

  async function handleLaunchPwa() {
    await runMutation(() => issuePosHandoffTicket(), {
      errorFallback: "Failed to create 60-second POS handoff ticket.",
      onSuccess: (res) => {
        const url = res.data.redirect_url;
        setRevealedSecret(`60-second handoff ready: ${url}`);
        if (typeof window !== "undefined") {
          window.open(url, "_blank", "noopener,noreferrer");
        }
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Point of Sale · Offline Sync Engine"
        title="POS Console & Recovery Center"
        description="Manage DPoP terminal pairing, EOEK rotation, the Sync Resolution Center, offline anomalies, and .japra-pos-backup quarantine recovery."
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={feedback.clearFeedback}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      <ErpTabBar<PosTabKey>
        ariaLabel="POS Module Navigation"
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          {
            key: "devices",
            label: "Devices & Handoff",
            count: devices.length,
            visible: canAccessDevicesTab,
          },
          {
            key: "sync",
            label: "Sync Resolution",
            count: openFailedCount,
            visible: !isHardSuspended,
          },
          {
            key: "anomalies",
            label: "Anomalies & QRIS",
            count: openAnomalyCount,
            visible: !isHardSuspended && canAccessAnomaliesTab,
          },
          {
            key: "quarantine",
            label: "Quarantine & Opname",
            count: openQuarantineCount,
          },
          {
            key: "orders",
            label: "Shifts, Receipts & Refunds",
            count: shifts.length,
            visible: !isHardSuspended,
          },
        ]}
      />

      {loading ? (
        <ErpStatusBox message="Loading Point of Sale console from primary database..." />
      ) : activeTab === "devices" ? (
        <PosDevicesPanel
          devices={devices}
          meta={devicesMeta}
          isTrial={isTrial}
          isTa={isTa}
          canManageDevices={canManageDevices}
          canLaunchCashierPwa={canManageDevices || (isTrial && isTa)}
          canForceDecommission={isTa}
          submitting={submitting}
          revealedSecretBanner={revealedSecret}
          onLaunchCashierPwa={handleLaunchPwa}
          onProvisionSandbox={async () => {
            await runMutation(() => provisionPosSandbox(branchParam), {
              errorFallback: "Failed to provision SANDBOX-POS-01.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Virtual terminal SANDBOX-POS-01 is active for Trial cashier testing.",
                );
                await reload();
              },
            });
          }}
          onPairDevice={async (payload) => {
            await runMutation(
              () => pairPosDevice({ branch_id: branchParam, ...payload }),
              {
                errorFallback: "Failed to pair POS terminal.",
                onSuccess: async (res) => {
                  setRevealedSecret(
                    `16-char EOEK (${res.data.data.device.device_name}): ${res.data.data.eoek} | Token: ${res.data.data.device_token}`,
                  );
                  feedback.setNotice(
                    "POS terminal paired and 72h quota lease issued.",
                  );
                  await reload();
                },
              },
            );
          }}
          onRotateEoek={async (deviceId) => {
            await runMutation(() => rotatePosDeviceEoek(deviceId), {
              errorFallback: "Failed to rotate device EOEK.",
              onSuccess: async (res) => {
                setRevealedSecret(
                  `New EOEK (${res.data.data.device.device_name} v${res.data.data.device.eoek_version}): ${res.data.data.eoek}`,
                );
                feedback.setNotice(
                  "Device EOEK rotated and update broadcast.",
                );
                await reload();
              },
            });
          }}
          onForceCloseShift={async (deviceId, payload) => {
            await runMutation(
              () => forceClosePosDeviceShift(deviceId, payload),
              {
                errorFallback: "Failed to force-close shift.",
                onSuccess: async () => {
                  feedback.setNotice("Terminal shift force-closed.");
                  await reload();
                },
              },
            );
          }}
          onForceDecommission={async (deviceId, payload) => {
            await runMutation(
              () => forceDecommissionPosDevice(deviceId, payload),
              {
                errorFallback: "Failed to force-decommission device.",
                onSuccess: async (res) => {
                  feedback.setNotice(
                    `Device permanently decommissioned. Ad-hoc Stock Opname (${res.data.data.adhoc_opname_id.slice(0, 8)}) created.`,
                  );
                  await reload();
                },
              },
            );
          }}
        />
      ) : activeTab === "sync" ? (
        <PosSyncResolutionPanel
          batches={batches}
          failedItems={failedItems}
          canResolve={canResolveSync}
          submitting={submitting}
          onResolveFailedItem={async (itemId, payload) => {
            await runMutation(() => resolvePosSyncFailedItem(itemId, payload), {
              errorFallback: "Failed to resolve failed sync receipt.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Offline sync resolution applied.",
                );
                await reload();
              },
            });
          }}
        />
      ) : activeTab === "anomalies" ? (
        <PosAnomalyAuditsPanel
          anomalies={anomalies}
          canResolve={canResolveSync}
          submitting={submitting}
          onResolveAnomaly={async (auditId, payload) => {
            await runMutation(() => resolvePosAnomaly(auditId, payload), {
              errorFallback: "Failed to resolve POS anomaly audit.",
              onSuccess: async () => {
                feedback.setNotice(
                  "POS anomaly audit status updated.",
                );
                await reload();
              },
            });
          }}
        />
      ) : activeTab === "quarantine" ? (
        <PosQuarantineAndOpnamePanel
          devices={devices}
          batches={quarantinedBatches}
          opnameReviews={opnameReviews}
          canImportBackup={canReconcileQuarantine || isTa}
          canReconcileQuarantine={canReconcileQuarantine}
          canReconcileOpname={canReconcileOpname}
          submitting={submitting}
          onImportBackup={async (payload) => {
            await runMutation(() => importPosBackup(payload), {
              errorFallback: "Failed to decrypt or import .japra-pos-backup.",
              onSuccess: async (res) => {
                feedback.setNotice(
                  `Backup imported to quarantine: ${res.data.imported_items} new items (${res.data.duplicate_skipped} duplicates skipped).`,
                );
                await reload();
              },
            });
          }}
          onReconcileQuarantine={async (batchId, payload) => {
            await runMutation(
              () => reconcilePosQuarantinedBatch(batchId, payload),
              {
                errorFallback: "Failed to reconcile quarantined batch.",
                onSuccess: async (res) => {
                  feedback.setNotice(
                    res.data.approval_item_id
                      ? "Reconciliation escalated to the Tenant Admin Approval Inbox."
                      : "Quarantined batch reconciled.",
                  );
                  await reload();
                },
              },
            );
          }}
          onResolveOpnameReview={async (reviewId, payload) => {
            await runMutation(() => resolvePosOpnameReview(reviewId, payload), {
              errorFallback:
                "Failed to reconcile offline sales against opname.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Stock opname conflict review resolved.",
                );
                await reload();
              },
            });
          }}
        />
      ) : (
        <PosOrdersAndRefundsPanel
          shifts={shifts}
          orders={orders}
          refunds={refunds}
          canSubmitRefund={canSubmitRefund}
          submitting={submitting}
          onSubmitRefund={async (payload) => {
            await runMutation(() => submitPosCrossShiftRefund(payload), {
              errorFallback: "Failed to submit cross-shift refund.",
              onSuccess: async (res) => {
                feedback.setNotice(
                  `Refund ${res.data.data.refund_number} submitted to the Tier 2 Tenant Admin Approval Inbox.`,
                );
                await reload();
              },
            });
          }}
        />
      )}
    </div>
  );
}
