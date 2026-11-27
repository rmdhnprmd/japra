"use client";

import type { PosDeviceDto } from "@japra/api-contract";
import { KeyRound, Laptop, Play, PowerOff, RefreshCw, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";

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
  onProvisionSandbox: () => Promise<void>;
  onPairDevice: (payload: {
    device_name: string;
    device_fingerprint: string;
    device_public_key: string;
    manager_pin?: string;
    online_pin?: string;
  }) => Promise<void>;
  onRotateEoek: (deviceId: string) => Promise<void>;
  onForceCloseShift: (
    deviceId: string,
    payload: {
      actual_closing_cash: number;
      variance_resolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
      notes: string;
    },
  ) => Promise<void>;
  onForceDecommission: (
    deviceId: string,
    payload: { online_pin: string; reason: string; expected_unreconciled_cash: number },
  ) => Promise<void>;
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
  const [deviceName, setDeviceName] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [publicKey, setPublicKey] = useState("ECDSA-P256-HARDWARE-PUBKEY");
  const [pin, setPin] = useState("");

  const [forceCloseDeviceId, setForceCloseDeviceId] = useState<string | null>(null);
  const [actualCash, setActualCash] = useState("0");
  const [varianceRes, setVarianceRes] = useState<"EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE">("EXPENSE_OR_OVERAGE");
  const [closeNotes, setCloseNotes] = useState("");

  const [decommDeviceId, setDecommDeviceId] = useState<string | null>(null);
  const [decommPin, setDecommPin] = useState("");
  const [decommReason, setDecommReason] = useState("");
  const [decommCash, setDecommCash] = useState("0");

  async function handlePairSubmit(e: FormEvent) {
    e.preventDefault();
    await onPairDevice({
      device_name: deviceName.trim(),
      device_fingerprint: fingerprint.trim(),
      device_public_key: publicKey.trim(),
      ...(isTa ? { online_pin: pin.trim() } : { manager_pin: pin.trim() }),
    });
    setDeviceName("");
    setFingerprint("");
    setPin("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Plan Quota ({meta?.subscription_tier ?? "TRIAL"}):{" "}
            {meta?.max_pos_devices_per_branch !== null && meta?.max_pos_devices_per_branch !== undefined
              ? `${meta.max_pos_devices_per_branch} devices / branch`
              : "Unlimited"}
            {" · "}
            Xendit QRIS: {meta?.xendit_enabled ? "Active" : "Adapter / Sandbox"}
          </p>
          <p className="text-xs text-muted">
            Launch the isolated offline-first Cashier PWA via a 60-second handoff or manage branch terminals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isTrial ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onProvisionSandbox()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs font-medium text-ink transition hover:border-accent disabled:opacity-50"
            >
              <Laptop className="size-3.5" aria-hidden />
              <span>Provision SANDBOX-POS-01</span>
            </button>
          ) : null}
          {canLaunchCashierPwa ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onLaunchCashierPwa()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
            >
              <Play className="size-3.5" aria-hidden />
              <span>Launch Cashier Terminal (PWA)</span>
            </button>
          ) : null}
        </div>
      </div>

      {revealedSecretBanner ? (
        <div className="rounded-xl border border-accent/40 bg-tint-mint px-4 py-3 font-mono text-xs text-[var(--tint-ink-mint)]">
          {revealedSecretBanner}
        </div>
      ) : null}

      {canManageDevices ? (
        <form onSubmit={handlePairSubmit} className="grid gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-5">
          <input
            required
            placeholder="Terminal name (e.g., Front Register 01)"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
          <input
            required
            placeholder="Device fingerprint"
            value={fingerprint}
            onChange={(e) => setFingerprint(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
          <input
            required
            placeholder="ECDSA P-256 Public Key"
            value={publicKey}
            onChange={(e) => setPublicKey(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
          <input
            required
            type="password"
            placeholder={isTa ? "Tenant Admin Online PIN (6–8 digits)" : "Manager POS PIN (6 digits)"}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-bg transition hover:opacity-90 disabled:opacity-50"
          >
            Pair New Device
          </button>
        </form>
      ) : null}

      {devices.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          No POS devices registered in this branch scope yet.
        </div>
      ) : (
        <div className="space-y-3">
          {devices.map((device) => (
            <div key={device.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-ink">{device.device_name}</h3>
                    {device.is_sandbox ? (
                      <span className="rounded-full border border-accent/40 bg-bg px-2 py-0.5 font-mono text-[10px] text-accent">
                        SANDBOX
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        device.status === "ACTIVE"
                          ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                          : "bg-danger-soft text-danger-ink"
                      }`}
                    >
                      {device.status}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      {device.branch_code ?? device.branch_name} · EOEK ****{device.eoek_last4 ?? "----"} (v{device.eoek_version})
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-muted tabular-nums">
                    Pending queue: {device.pending_queue_count ?? 0} · Last sync: {formatDateTimeId(device.last_synced_at)}
                    {device.open_shift ? ` · OPEN Shift: ${device.open_shift.shift_number} (${device.open_shift.cashier_name ?? "Cashier"})` : ""}
                    {device.open_shift?.is_cover_shift ? " [COVER SHIFT]" : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManageDevices && device.status !== "DECOMMISSIONED" ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void onRotateEoek(device.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-accent disabled:opacity-50"
                    >
                      <RefreshCw className="size-3" aria-hidden />
                      <span>Rotate EOEK</span>
                    </button>
                  ) : null}
                  {device.open_shift ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setForceCloseDeviceId(forceCloseDeviceId === device.id ? null : device.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-2"
                    >
                      <KeyRound className="size-3" aria-hidden />
                      <span>Force Close Shift</span>
                    </button>
                  ) : null}
                  {canForceDecommission && device.status !== "DECOMMISSIONED" ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setDecommDeviceId(decommDeviceId === device.id ? null : device.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-danger-border px-2.5 py-1.5 text-[11px] font-medium text-danger-ink hover:bg-danger-soft"
                    >
                      <PowerOff className="size-3" aria-hidden />
                      <span>Force Decommission</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {forceCloseDeviceId === device.id ? (
                <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg p-3 md:grid-cols-4">
                  <input
                    type="number"
                    min="0"
                    placeholder="Counted physical cash (Rp)"
                    value={actualCash}
                    onChange={(e) => setActualCash(e.target.value)}
                    className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                  />
                  <select
                    value={varianceRes}
                    onChange={(e) => setVarianceRes(e.target.value as "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE")}
                    className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
                  >
                    <option value="EXPENSE_OR_OVERAGE">Post Variance to Expense / Overage</option>
                    <option value="STAFF_RECEIVABLE">Cashier Receivable (PP 36/2021)</option>
                  </select>
                  <input
                    placeholder="Force-close notes"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      void onForceCloseShift(device.id, {
                        actual_closing_cash: Number(actualCash || 0),
                        variance_resolution: varianceRes,
                        notes: closeNotes || "Force close via ERP POS Hub",
                      });
                      setForceCloseDeviceId(null);
                    }}
                    className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-50"
                  >
                    Confirm Force Close
                  </button>
                </div>
              ) : null}

              {decommDeviceId === device.id ? (
                <div className="mt-3 space-y-2 rounded-xl border border-danger-border bg-danger-soft/40 p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-danger-ink">
                    <ShieldAlert className="size-3.5" aria-hidden />
                    <span>High-Risk Tenant Admin Action: Requires active 2FA, no active 24h PIN cooldown, and a verified External Auditor email.</span>
                  </p>
                  <div className="grid gap-2 md:grid-cols-4">
                    <input
                      type="password"
                      placeholder="Tenant Admin Online PIN"
                      value={decommPin}
                      onChange={(e) => setDecommPin(e.target.value)}
                      className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Estimated lost cash (Rp)"
                      value={decommCash}
                      onChange={(e) => setDecommCash(e.target.value)}
                      className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                    />
                    <input
                      placeholder="Reason (e.g., tablet lost or damaged beyond repair)"
                      value={decommReason}
                      onChange={(e) => setDecommReason(e.target.value)}
                      className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
                    />
                    <button
                      type="button"
                      disabled={submitting || decommPin.trim().length < 6 || decommReason.trim().length < 5}
                      onClick={() => {
                        void onForceDecommission(device.id, {
                          online_pin: decommPin.trim(),
                          reason: decommReason.trim(),
                          expected_unreconciled_cash: Number(decommCash || 0),
                        });
                        setDecommDeviceId(null);
                      }}
                      className="rounded-lg bg-danger-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Decommission Permanently
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
