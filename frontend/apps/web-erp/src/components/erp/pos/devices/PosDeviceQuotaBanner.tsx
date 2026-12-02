import { Laptop, Play } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface PosDeviceQuotaBannerProps {
  meta: {
    max_pos_devices_per_branch: number | null;
    subscription_tier: string;
    xendit_enabled: boolean;
  } | null;
  isTrial: boolean;
  canLaunchCashierPwa: boolean;
  submitting: boolean;
  onProvisionSandbox: () => Promise<boolean>;
  onLaunchCashierPwa: () => Promise<void>;
}

/**
 * Displays POS plan quota, Xendit status, and quick-launch controls for sandbox/Cashier PWA.
 */
export function PosDeviceQuotaBanner({
  meta,
  isTrial,
  canLaunchCashierPwa,
  submitting,
  onProvisionSandbox,
  onLaunchCashierPwa,
}: PosDeviceQuotaBannerProps) {
  return (
    <ErpCallout
      tone="neutral"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface p-5"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
          Plan Quota ({formatEnumLabel(meta?.subscription_tier ?? "TRIAL")}):{" "}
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
          <ErpButton
            variant="secondary"
            disabled={submitting}
            onClick={() => void onProvisionSandbox()}
            className="px-3"
          >
            <Laptop className="size-3.5" aria-hidden />
            <span>Provision SANDBOX-POS-01</span>
          </ErpButton>
        ) : null}
        {canLaunchCashierPwa ? (
          <ErpButton
            disabled={submitting}
            onClick={() => void onLaunchCashierPwa()}
          >
            <Play className="size-3.5" aria-hidden />
            <span>Launch Cashier Terminal (PWA)</span>
          </ErpButton>
        ) : null}
      </div>
    </ErpCallout>
  );
}
