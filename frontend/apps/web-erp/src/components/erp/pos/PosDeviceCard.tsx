"use client";

import type { PosDeviceDto } from "@japra/api-contract";
import { KeyRound, PowerOff, RefreshCw } from "lucide-react";
import { useState } from "react";
import {
  PosDeviceDecommissionForm,
  PosDeviceForceCloseForm,
} from "@/components/erp/pos/PosDeviceActionForms";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface PosDeviceCardProps {
  device: PosDeviceDto;
  canManageDevices: boolean;
  canForceDecommission: boolean;
  submitting: boolean;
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

export function PosDeviceCard({
  device,
  canManageDevices,
  canForceDecommission,
  submitting,
  onRotateEoek,
  onForceCloseShift,
  onForceDecommission,
}: PosDeviceCardProps) {
  const [activeForm, setActiveForm] = useState<"force_close" | "decommission" | null>(null);

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-ink">{device.device_name}</h3>
            {device.is_sandbox ? (
              <ErpStatusBadge mono={false} className="border-accent/40 bg-bg px-2 font-medium text-accent">
                Sandbox
              </ErpStatusBadge>
            ) : null}
            <ErpStatusBadge
              tone={device.status === "ACTIVE" ? "mint" : "danger"}
              mono={false}
              className="border-transparent px-2"
            >
              {formatEnumLabel(device.status)}
            </ErpStatusBadge>
            <span className="font-mono text-[11px] text-muted">
              {device.branch_code ?? device.branch_name} · EOEK ****{device.eoek_last4 ?? "----"} (v{device.eoek_version})
            </span>
          </div>
          <p className="font-mono text-[11px] text-muted tabular-nums">
            Pending queue: {device.pending_queue_count ?? 0} · Last sync: {formatDateTimeId(device.last_synced_at)}
            {device.open_shift ? ` · Open Shift: ${device.open_shift.shift_number} (${device.open_shift.cashier_name ?? "Cashier"})` : ""}
            {device.open_shift?.is_cover_shift ? " [Cover Shift]" : ""}
          </p>
          {device.status === "DECOMMISSIONED" && (device.decommissioned_at || device.decommission_reason) ? (
            <p className="font-mono text-[11px] text-danger-ink/80">
              {device.decommissioned_at ? `Decommissioned: ${formatDateTimeId(device.decommissioned_at)}` : "Decommissioned"}
              {device.decommission_reason ? ` · Reason: ${device.decommission_reason}` : ""}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageDevices && device.status !== "DECOMMISSIONED" ? (
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => void onRotateEoek(device.id)}
              className="border-line-strong px-2.5 text-[11px] font-medium text-ink"
            >
              <RefreshCw className="size-3" aria-hidden />
              <span>Rotate EOEK</span>
            </ErpButton>
          ) : null}
          {device.open_shift ? (
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => setActiveForm((v) => (v === "force_close" ? null : "force_close"))}
              className="border-warning-border px-2.5 text-[11px] font-medium text-ink hover:border-warning-border hover:bg-surface-2 hover:text-ink"
            >
              <KeyRound className="size-3" aria-hidden />
              <span>Force Close Shift</span>
            </ErpButton>
          ) : null}
          {canForceDecommission && device.status !== "DECOMMISSIONED" ? (
            <ErpButton
              variant="danger"
              size="sm"
              disabled={submitting}
              onClick={() => setActiveForm((v) => (v === "decommission" ? null : "decommission"))}
              className="bg-transparent px-2.5 text-[11px] font-medium hover:bg-danger-soft"
            >
              <PowerOff className="size-3" aria-hidden />
              <span>Force Decommission</span>
            </ErpButton>
          ) : null}
        </div>
      </div>

      {activeForm === "force_close" ? (
        <PosDeviceForceCloseForm
          deviceId={device.id}
          submitting={submitting}
          onForceCloseShift={onForceCloseShift}
          onDone={() => setActiveForm(null)}
        />
      ) : null}

      {activeForm === "decommission" ? (
        <PosDeviceDecommissionForm
          deviceId={device.id}
          submitting={submitting}
          onForceDecommission={onForceDecommission}
          onDone={() => setActiveForm(null)}
        />
      ) : null}
    </div>
  );
}
