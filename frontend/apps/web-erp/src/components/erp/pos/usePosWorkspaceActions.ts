"use client";

import {
  createPosPaymentChannel,
  createPosSettlementBatch,
  forceClosePosDeviceShift,
  forceDecommissionPosDevice,
  importPosBackup,
  pairPosDevice,
  postPosSettlementBatch,
  provisionPosSandbox,
  reconcilePosQuarantinedBatch,
  resolvePosAnomaly,
  resolvePosOpnameReview,
  resolvePosSyncFailedItem,
  rotatePosDeviceEoek,
  submitPosCrossShiftRefund,
  updatePosPaymentChannel,
} from "@/lib/workspace/workspaceClient";
import type { PosWorkspaceData } from "./usePosWorkspaceData";

export function usePosWorkspaceActions(ws: PosWorkspaceData) {
  const { execAndReload, branchParam, setRevealedSecret } = ws;

  return {
    provisionSandbox: () =>
      execAndReload(
        () => provisionPosSandbox(branchParam),
        "Failed to provision SANDBOX-POS-01.",
        () => "Virtual terminal SANDBOX-POS-01 is active for Trial cashier testing.",
      ),

    pairDevice: (payload: Parameters<typeof pairPosDevice>[0]) =>
      execAndReload(
        () => pairPosDevice({ branch_id: branchParam, ...payload }),
        "Failed to pair POS terminal.",
        () => "POS terminal paired and 72h quota lease issued.",
        (res) =>
          setRevealedSecret(
            `16-char EOEK (${res.data.data.device.device_name}): ${res.data.data.eoek} | Token: ${res.data.data.device_token}`,
          ),
      ),

    rotateEoek: (deviceId: string) =>
      execAndReload(
        () => rotatePosDeviceEoek(deviceId),
        "Failed to rotate device EOEK.",
        () => "Device EOEK rotated and update broadcast.",
        (res) =>
          setRevealedSecret(
            `New EOEK (${res.data.data.device.device_name} v${res.data.data.device.eoek_version}): ${res.data.data.eoek}`,
          ),
      ),

    forceCloseShift: (
      deviceId: string,
      payload: Parameters<typeof forceClosePosDeviceShift>[1],
    ) =>
      execAndReload(
        () => forceClosePosDeviceShift(deviceId, payload),
        "Failed to force-close shift.",
        () => "Terminal shift force-closed.",
      ),

    forceDecommission: (
      deviceId: string,
      payload: Parameters<typeof forceDecommissionPosDevice>[1],
    ) =>
      execAndReload(
        () => forceDecommissionPosDevice(deviceId, payload),
        "Failed to force-decommission device.",
        (res) =>
          `Device permanently decommissioned. Ad-hoc Stock Opname (${res.data.data.adhoc_opname_id.slice(0, 8)}) created.`,
      ),

    resolveFailedItem: (
      itemId: string,
      payload: Parameters<typeof resolvePosSyncFailedItem>[1],
    ) =>
      execAndReload(
        () => resolvePosSyncFailedItem(itemId, payload),
        "Failed to resolve failed sync receipt.",
        () => "Offline sync resolution applied.",
      ),

    resolveAnomaly: (
      auditId: string,
      payload: Parameters<typeof resolvePosAnomaly>[1],
    ) =>
      execAndReload(
        () => resolvePosAnomaly(auditId, payload),
        "Failed to resolve POS anomaly audit.",
        () => "POS anomaly audit status updated.",
      ),

    importBackup: (payload: Parameters<typeof importPosBackup>[0]) =>
      execAndReload(
        () => importPosBackup(payload),
        "Failed to decrypt or import .japra-pos-backup.",
        (res) =>
          `Backup imported to quarantine: ${res.data.imported_items} new items (${res.data.duplicate_skipped} duplicates skipped).`,
      ),

    reconcileQuarantine: (
      batchId: string,
      payload: Parameters<typeof reconcilePosQuarantinedBatch>[1],
    ) =>
      execAndReload(
        () => reconcilePosQuarantinedBatch(batchId, payload),
        "Failed to reconcile quarantined batch.",
        (res) =>
          res.data.approval_item_id
            ? "Reconciliation escalated to the Tenant Admin Approval Inbox."
            : "Quarantined batch reconciled.",
      ),

    resolveOpnameReview: (
      reviewId: string,
      payload: Parameters<typeof resolvePosOpnameReview>[1],
    ) =>
      execAndReload(
        () => resolvePosOpnameReview(reviewId, payload),
        "Failed to reconcile offline sales against opname.",
        () => "Stock opname conflict review resolved.",
      ),

    submitRefund: (payload: Parameters<typeof submitPosCrossShiftRefund>[0]) =>
      execAndReload(
        () => submitPosCrossShiftRefund(payload),
        "Failed to submit cross-shift refund.",
        (res) =>
          `Refund ${res.data.data.refund_number} submitted to the Tier 2 Tenant Admin Approval Inbox.`,
      ),

    createChannel: (payload: Omit<Parameters<typeof createPosPaymentChannel>[0], "branch_id">) =>
      execAndReload(
        () => createPosPaymentChannel({ branch_id: branchParam, ...payload }),
        "Failed to create POS payment channel.",
        () => "POS payment channel saved and synced to terminal bootstrap.",
      ),

    toggleChannelActive: (channelId: string, nextActive: boolean) =>
      execAndReload(
        () => updatePosPaymentChannel(channelId, { is_active: nextActive }),
        "Failed to update POS payment channel status.",
        () => `Payment channel ${nextActive ? "enabled" : "disabled"}.`,
      ),

    createSettlementBatch: (
      payload: Omit<Parameters<typeof createPosSettlementBatch>[0], "branch_id">,
    ) =>
      execAndReload(
        () => createPosSettlementBatch({ branch_id: branchParam, ...payload }),
        "Failed to create settlement reconciliation batch.",
        (res) => `Draft settlement batch ${res.data.data.settlement_number} created.`,
      ),

    postSettlementBatch: (batchId: string) =>
      execAndReload(
        () => postPosSettlementBatch(batchId),
        "Failed to post settlement batch to GL.",
        (res) =>
          `Settlement batch ${res.data.data.settlement_number} posted to GL (${res.data.data.journal_number ?? "OK"}).`,
      ),
  };
}
