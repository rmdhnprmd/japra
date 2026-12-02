"use client";

import type { PosDeviceDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { PosDeviceCard } from "@/components/erp/pos/devices/PosDeviceCard";
import { PosDeviceQuotaBanner } from "@/components/erp/pos/devices/PosDeviceQuotaBanner";
import { PosPairDeviceForm } from "@/components/erp/pos/devices/PosPairDeviceForm";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";

type DeviceStatusFilter = "active" | "decommissioned" | "all";

interface PosDevicesPanelProps {
  devices: PosDeviceDto[];
  meta: {
    max_pos_devices_per_branch: number | null;
    subscription_tier: string;
    xendit_enabled: boolean;
  } | null;
  isTrial: boolean;
  isTa: boolean;
  canManageDevices: boolean;
  canLaunchCashierPwa: boolean;
  canForceDecommission: boolean;
  submitting: boolean;
  revealedSecretBanner: string | null;
  onLaunchCashierPwa: () => Promise<void>;
  onProvisionSandbox: () => Promise<boolean>;
  onPairDevice: (payload: {
    device_name: string;
    device_fingerprint: string;
    device_public_key: string;
    manager_pin?: string;
    online_pin?: string;
  }) => Promise<boolean>;
  onRotateEoek: (deviceId: string) => Promise<boolean>;
  onForceCloseShift: (
    deviceId: string,
    payload: {
      actual_closing_cash: number;
      variance_resolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
      notes: string;
    },
  ) => Promise<boolean>;
  onForceDecommission: (
    deviceId: string,
    payload: { online_pin: string; reason: string; expected_unreconciled_cash: number },
  ) => Promise<boolean>;
}

export function PosDevicesPanel({
  devices,
  meta,
  isTrial,
  isTa,
  canManageDevices,
  canLaunchCashierPwa,
  canForceDecommission,
  submitting,
  revealedSecretBanner,
  onLaunchCashierPwa,
  onProvisionSandbox,
  onPairDevice,
  onRotateEoek,
  onForceCloseShift,
  onForceDecommission,
}: PosDevicesPanelProps) {
  const [statusFilter, setStatusFilter] = useState<DeviceStatusFilter>("active");

  const { activeCount, decommissionedCount, filteredDevices, filterTabs } = useMemo(() => {
    const active = devices.filter((d) => d.status !== "DECOMMISSIONED");
    const decommissioned = devices.filter((d) => d.status === "DECOMMISSIONED");
    const filtered =
      statusFilter === "active" ? active : statusFilter === "decommissioned" ? decommissioned : devices;

    const tabs: ReadonlyArray<ErpButtonTabItem<DeviceStatusFilter>> = [
      { key: "active", label: "Active", count: active.length },
      { key: "decommissioned", label: "Decommissioned", count: decommissioned.length },
      { key: "all", label: "All", count: devices.length },
    ];

    return {
      activeCount: active.length,
      decommissionedCount: decommissioned.length,
      filteredDevices: filtered,
      filterTabs: tabs,
    };
  }, [devices, statusFilter]);

  return (
    <div className="space-y-4">
      <PosDeviceQuotaBanner
        meta={meta}
        isTrial={isTrial}
        canLaunchCashierPwa={canLaunchCashierPwa}
        submitting={submitting}
        onProvisionSandbox={onProvisionSandbox}
        onLaunchCashierPwa={onLaunchCashierPwa}
      />

      {revealedSecretBanner ? (
        <ErpCallout tone="success" className="border-accent/40 font-mono">
          {revealedSecretBanner}
        </ErpCallout>
      ) : null}

      {canManageDevices ? <PosPairDeviceForm isTa={isTa} submitting={submitting} onPairDevice={onPairDevice} /> : null}

      {devices.length === 0 ? (
        <ErpStatusBox message="No POS devices registered in this branch scope yet." />
      ) : (
        <div className="space-y-3">
          <ErpTabBar<DeviceStatusFilter>
            ariaLabel="Filter POS terminals by status"
            activeKey={statusFilter}
            onChange={setStatusFilter}
            items={filterTabs}
          />

          {filteredDevices.length === 0 ? (
            <ErpStatusBox
              message={
                statusFilter === "active"
                  ? `No active POS terminals in this branch scope${decommissionedCount > 0 ? ` (${decommissionedCount} decommissioned archived)` : ""}.`
                  : statusFilter === "decommissioned"
                    ? `No decommissioned POS terminals in this branch scope${activeCount > 0 ? ` (${activeCount} active)` : ""}.`
                    : "No POS devices registered in this branch scope yet."
              }
            />
          ) : (
            filteredDevices.map((device) => (
              <PosDeviceCard
                key={device.id}
                device={device}
                canManageDevices={canManageDevices}
                canForceDecommission={canForceDecommission}
                submitting={submitting}
                onRotateEoek={onRotateEoek}
                onForceCloseShift={onForceCloseShift}
                onForceDecommission={onForceDecommission}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
