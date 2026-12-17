"use client";

import { PosAnomalyAuditsPanel } from "./sync-audit/PosAnomalyAuditsPanel";
import { PosChannelsAndSettlementPanel } from "./channels/PosChannelsAndSettlementPanel";
import { PosDevicesPanel } from "./devices/PosDevicesPanel";
import { PosOrdersAndRefundsPanel } from "./orders/PosOrdersAndRefundsPanel";
import { PosQuarantineAndOpnamePanel } from "./sync-audit/PosQuarantineAndOpnamePanel";
import { PosSyncResolutionPanel } from "./sync-audit/PosSyncResolutionPanel";
import { usePosWorkspaceActions } from "./usePosWorkspaceActions";
import type { PosWorkspaceData } from "./usePosWorkspaceData";

interface PosWorkspacePanelsProps {
  ws: PosWorkspaceData;
}

export function PosWorkspacePanels({ ws }: PosWorkspacePanelsProps) {
  const actions = usePosWorkspaceActions(ws);

  switch (ws.activeTab) {
    case "devices":
      return (
        <PosDevicesPanel
          devices={ws.devices}
          meta={ws.devicesMeta}
          isTrial={ws.isTrial}
          isTa={ws.isTa}
          canManageDevices={ws.canManageDevices}
          canLaunchCashierPwa={ws.canManageDevices || (ws.isTrial && ws.isTa)}
          canForceDecommission={ws.isTa}
          submitting={ws.submitting}
          revealedSecretBanner={ws.revealedSecret}
          onLaunchCashierPwa={ws.handleLaunchPwa}
          onProvisionSandbox={actions.provisionSandbox}
          onPairDevice={actions.pairDevice}
          onRotateEoek={actions.rotateEoek}
          onForceCloseShift={actions.forceCloseShift}
          onForceDecommission={actions.forceDecommission}
        />
      );

    case "channels":
      return (
        <PosChannelsAndSettlementPanel
          channels={ws.channels}
          coas={ws.channelCoas}
          settlementBatches={ws.settlementBatches}
          unsettledSummary={ws.unsettledSummary}
          canManageChannels={ws.canManageChannels}
          canPostSettlement={ws.canPostSettlement}
          currentUserId={ws.currentUserId}
          submitting={ws.submitting}
          onCreateChannel={actions.createChannel}
          onToggleChannelActive={actions.toggleChannelActive}
          onCreateSettlementBatch={actions.createSettlementBatch}
          onPostSettlementBatch={actions.postSettlementBatch}
        />
      );

    case "sync":
      return (
        <PosSyncResolutionPanel
          batches={ws.batches}
          failedItems={ws.failedItems}
          canResolve={ws.canResolveSync}
          submitting={ws.submitting}
          onResolveFailedItem={actions.resolveFailedItem}
        />
      );

    case "anomalies":
      return (
        <PosAnomalyAuditsPanel
          anomalies={ws.anomalies}
          canResolve={ws.canResolveSync}
          submitting={ws.submitting}
          onResolveAnomaly={actions.resolveAnomaly}
        />
      );

    case "quarantine":
      return (
        <PosQuarantineAndOpnamePanel
          devices={ws.devices}
          batches={ws.quarantinedBatches}
          opnameReviews={ws.opnameReviews}
          canImportBackup={ws.canReconcileQuarantine || ws.isTa}
          canReconcileQuarantine={ws.canReconcileQuarantine}
          canReconcileOpname={ws.canReconcileOpname}
          submitting={ws.submitting}
          onImportBackup={actions.importBackup}
          onReconcileQuarantine={actions.reconcileQuarantine}
          onResolveOpnameReview={actions.resolveOpnameReview}
        />
      );

    case "orders":
    default:
      return (
        <PosOrdersAndRefundsPanel
          shifts={ws.shifts}
          orders={ws.orders}
          refunds={ws.refunds}
          canSubmitRefund={ws.canSubmitRefund}
          submitting={ws.submitting}
          onSubmitRefund={actions.submitRefund}
        />
      );
  }
}
