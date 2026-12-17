"use client";

import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { PosWorkspacePanels } from "./PosWorkspacePanels";
import { type PosTabKey, usePosWorkspaceData } from "./usePosWorkspaceData";

export function PosWorkspace() {
  const ws = usePosWorkspaceData();

  return (
    <div>
      <ErpPageHeader
        icon="pos"
        title="POS Console & Recovery Center"
        description="Manage DPoP terminal pairing, EOEK rotation, the Sync Resolution Center, offline anomalies, and .japra-pos-backup quarantine recovery."
      />

      <ErpTabBar<PosTabKey>
        variant="folder"
        ariaLabel="POS Module Navigation"
        activeKey={ws.activeTab}
        onChange={ws.handleTabChange}
        items={[
          {
            key: "devices",
            label: "Devices & Handoff",
            count: ws.devices.length,
            visible: ws.canAccessDevicesTab,
          },
          {
            key: "channels",
            label: "Channels & Settlement",
            count: ws.unsettledSummary.length,
            visible: !ws.isHardSuspended,
          },
          {
            key: "sync",
            label: "Sync Resolution",
            count: ws.openFailedCount,
            visible: !ws.isHardSuspended,
          },
          {
            key: "anomalies",
            label: "Anomalies & QRIS",
            count: ws.openAnomalyCount,
            visible: !ws.isHardSuspended && ws.canAccessAnomaliesTab,
          },
          {
            key: "quarantine",
            label: "Quarantine & Opname",
            count: ws.openQuarantineCount,
          },
          {
            key: "orders",
            label: "Shifts, Receipts & Refunds",
            count: ws.shifts.length,
            visible: !ws.isHardSuspended,
          },
        ]}
      />

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpFeedbackAlerts
          blockPayload={ws.feedback.blockPayload}
          onDismissBlock={() => ws.feedback.setBlockPayload(null)}
          errorMessage={ws.feedback.errorMessage}
          notice={ws.feedback.notice}
        />

        {ws.loading ? (
          <ErpStatusBox message="Loading Point of Sale console from primary database..." />
        ) : (
          <PosWorkspacePanels ws={ws} />
        )}
      </ErpPageSheet>
    </div>
  );
}
