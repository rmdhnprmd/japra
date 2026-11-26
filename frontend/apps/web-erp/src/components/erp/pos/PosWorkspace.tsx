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
): PosTabKey {
  if (isHardSuspended) return "quarantine";
  if (
    rawTab === "sync" ||
    rawTab === "anomalies" ||
    rawTab === "quarantine" ||
    rawTab === "orders"
  ) {
    return rawTab;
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
  const queryKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{
    query: string;
    tab: PosTabKey;
  } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryKey
      ? tabOverride.tab
      : parseInitialTab(searchParams.get("tab"), isHardSuspended);

  function handleTabChange(nextTab: PosTabKey) {
    setTabOverride({ query: queryKey, tab: nextTab });
    const nextParams = new URLSearchParams(queryKey);
    if (nextTab === "devices") {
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
          "Gagal memuat daftar terminal POS.",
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

  const isTa = Boolean(context?.user.is_tenant_admin);
  const isTrial = (context?.tenant?.status ?? "").toUpperCase() === "TRIAL";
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
      errorFallback: "Gagal membuat tiket Handoff POS 60 detik.",
      onSuccess: (res) => {
        const url = res.data.redirect_url;
        setRevealedSecret(`Handoff 60 detik siap: ${url}`);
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
        description="Kelola pairing terminal DPoP, rotasi EOEK, Sync Resolution Center, Anomali Offline, dan pemulihan karantina .japra-pos-backup."
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={feedback.clearFeedback}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      <ErpTabBar<PosTabKey>
        ariaLabel="Navigasi Modul POS"
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          {
            key: "devices",
            label: "Perangkat & Handoff",
            count: devices.length,
          },
          {
            key: "sync",
            label: "Sync Resolution",
            count: openFailedCount,
            visible: !isHardSuspended,
          },
          {
            key: "anomalies",
            label: "Anomali & QRIS",
            count: openAnomalyCount,
            visible: !isHardSuspended,
          },
          {
            key: "quarantine",
            label: "Karantina & Opname",
            count: openQuarantineCount,
          },
          {
            key: "orders",
            label: "Shift, Struk & Retur",
            count: shifts.length,
            visible: !isHardSuspended,
          },
        ]}
      />

      {loading ? (
        <ErpStatusBox message="Memuat konsol Point of Sale dari Primary DB..." />
      ) : activeTab === "devices" ? (
        <PosDevicesPanel
          devices={devices}
          meta={devicesMeta}
          isTrial={isTrial}
          isTa={isTa}
          canManageDevices={canManageDevices}
          canForceDecommission={isTa}
          submitting={submitting}
          revealedSecretBanner={revealedSecret}
          onLaunchCashierPwa={handleLaunchPwa}
          onProvisionSandbox={async () => {
            await runMutation(() => provisionPosSandbox(branchParam), {
              errorFallback: "Gagal menyiapkan SANDBOX-POS-01.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Terminal virtual SANDBOX-POS-01 aktif untuk pengujian kasir Trial.",
                );
                await reload();
              },
            });
          }}
          onPairDevice={async (payload) => {
            await runMutation(
              () => pairPosDevice({ branch_id: branchParam, ...payload }),
              {
                errorFallback: "Gagal melakukan pairing terminal POS.",
                onSuccess: async (res) => {
                  setRevealedSecret(
                    `EOEK 16-karakter (${res.data.data.device.device_name}): ${res.data.data.eoek} | Token: ${res.data.data.device_token}`,
                  );
                  feedback.setNotice(
                    "Terminal POS berhasil dipairing dan Lease Kuota 72j diterbitkan.",
                  );
                  await reload();
                },
              },
            );
          }}
          onRotateEoek={async (deviceId) => {
            await runMutation(() => rotatePosDeviceEoek(deviceId), {
              errorFallback: "Gagal merotasi EOEK perangkat.",
              onSuccess: async (res) => {
                setRevealedSecret(
                  `EOEK Baru (${res.data.data.device.device_name} v${res.data.data.device.eoek_version}): ${res.data.data.eoek}`,
                );
                feedback.setNotice(
                  "EOEK perangkat berhasil dirotasi & event disiarkan.",
                );
                await reload();
              },
            });
          }}
          onForceCloseShift={async (deviceId, payload) => {
            await runMutation(
              () => forceClosePosDeviceShift(deviceId, payload),
              {
                errorFallback: "Gagal mengeksekusi Force Close Shift.",
                onSuccess: async () => {
                  feedback.setNotice("Shift terminal berhasil ditutup paksa.");
                  await reload();
                },
              },
            );
          }}
          onForceDecommission={async (deviceId, payload) => {
            await runMutation(
              () => forceDecommissionPosDevice(deviceId, payload),
              {
                errorFallback: "Gagal melakukan Force Decommission.",
                onSuccess: async (res) => {
                  feedback.setNotice(
                    `Perangkat dinonaktifkan permanen. Stock Opname ad-hoc (${res.data.data.adhoc_opname_id.slice(0, 8)}) dibuat.`,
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
              errorFallback: "Gagal menyelesaikan struk gagal sync.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Resolusi item sync offline berhasil diterapkan.",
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
              errorFallback: "Gagal menyelesaikan audit anomali POS.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Status audit anomali POS berhasil diperbarui.",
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
              errorFallback: "Gagal mendekripsi / mengimpor .japra-pos-backup.",
              onSuccess: async (res) => {
                feedback.setNotice(
                  `Backup diimpor ke karantina: ${res.data.imported_items} item baru (${res.data.duplicate_skipped} duplikat dilewati).`,
                );
                await reload();
              },
            });
          }}
          onReconcileQuarantine={async (batchId, payload) => {
            await runMutation(
              () => reconcilePosQuarantinedBatch(batchId, payload),
              {
                errorFallback: "Gagal merekonsiliasi batch karantina.",
                onSuccess: async (res) => {
                  feedback.setNotice(
                    res.data.approval_item_id
                      ? "Rekonsiliasi dieskalasikan ke Approval Inbox Tenant Admin."
                      : "Batch karantina berhasil direkonsiliasi.",
                  );
                  await reload();
                },
              },
            );
          }}
          onResolveOpnameReview={async (reviewId, payload) => {
            await runMutation(() => resolvePosOpnameReview(reviewId, payload), {
              errorFallback:
                "Gagal merekonsiliasi penjualan offline vs opname.",
              onSuccess: async () => {
                feedback.setNotice(
                  "Tinjauan konflik stok opname berhasil diselesaikan.",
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
              errorFallback: "Gagal mengajukan retur lintas shift.",
              onSuccess: async (res) => {
                feedback.setNotice(
                  `Retur ${res.data.data.refund_number} dikirim ke Approval Inbox Tier 2 Tenant Admin.`,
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
