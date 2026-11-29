"use client";

import { ShiftSummaryPrintView } from "@/components/pos/shift/ShiftSummaryPrintView";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ClockCalibrationModal } from "./ClockCalibrationModal";
import { IdleLockOverlay } from "./IdleLockOverlay";
import { OfflineSwitchCashierModal } from "./OfflineSwitchCashierModal";
import { PosIconRail } from "./shell/PosIconRail";
import { PosNavDrawer } from "./shell/PosNavDrawer";
import { PosSystemBannerBar } from "./shell/PosSystemBannerBar";
import { PosTopBar } from "./shell/PosTopBar";
import { usePosShellState } from "./shell/usePosShellState";
import { ThermalReceiptView } from "./ThermalReceiptView";

export function PosAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const pos = usePosSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { coverCountdown, showBackToErp, backHref, backLabel, banners } = usePosShellState(pos);
  const isSecurityBlocked = Boolean(
    pos.leaseState.clock_tampered || (pos.isIdleLocked && pos.bootstrap),
  );
  const isRegisterRoute = pathname === "/pos/register";
  const storeName = pos.bootstrap?.branch.brand_name || pos.bootstrap?.tenant.display_name || "JapraPOS";
  const branchName = pos.bootstrap?.branch.name ?? "";
  const logoDataUrl = pos.bootstrap?.branch.logo_data_url || pos.bootstrap?.tenant.logo_data_url || null;
  const branchAddress = pos.bootstrap?.branch.address ?? null;
  const branchPhone = pos.bootstrap?.branch.phone_number ?? null;

  return (
    <div className="relative min-h-svh text-ink print:min-h-0">
      <div className="pos-warm-glow no-print" aria-hidden="true" />
      <div
        inert={isSecurityBlocked}
        className="no-print flex min-h-svh"
      >
          <PosIconRail pathname={pathname} pos={pos} />

          <div className="flex min-w-0 flex-1 flex-col">
            <PosSystemBannerBar banners={banners} />

            <PosTopBar
              pos={pos}
              isRegisterRoute={isRegisterRoute}
              coverCountdown={coverCountdown}
              showBackToErp={showBackToErp}
              backHref={backHref}
              backLabel={backLabel}
              onOpenDrawer={() => setDrawerOpen(true)}
            />

            <main id="pos-main" className="no-print mx-auto w-full max-w-[1600px] flex-1 p-3 sm:p-5">
              {children}
            </main>
          </div>
        </div>

        <PosNavDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          pathname={pathname}
          pos={pos}
          showBackToErp={showBackToErp}
          backHref={backHref}
          backLabel={backLabel}
        />

        {pos.leaseState.clock_tampered ? (
          <ClockCalibrationModal onCalibrate={pos.calibrateClock} />
        ) : null}

        {pos.isIdleLocked && pos.bootstrap ? <IdleLockOverlay /> : null}

        <OfflineSwitchCashierModal
          open={pos.isSwitchCashierOpen}
          currentActorId={pos.bootstrap?.actor.id ?? ""}
          candidates={pos.offlineSwitchCandidates}
          onClose={pos.closeSwitchCashierModal}
          onConfirmSwitch={pos.switchCashierOffline}
          onOpenOnlineLogin={pos.forceOnlineSwitchCashier}
        />

        {pos.activePrintMode === "shift_summary" && pos.activeShift ? (
          <ShiftSummaryPrintView
            storeName={storeName}
            branchName={branchName}
            logoDataUrl={logoDataUrl}
            branchAddress={branchAddress}
            branchPhone={branchPhone}
            shift={pos.activeShift}
            shiftOrders={pos.shiftOrders}
            pendingQueueCount={pos.pendingQueueCount}
          />
        ) : (
          <ThermalReceiptView
            storeName={storeName}
            branchName={branchName}
            logoDataUrl={logoDataUrl}
            branchAddress={branchAddress}
            branchPhone={branchPhone}
            order={pos.lastPrintedReceipt?.order ?? null}
            cashTendered={pos.lastPrintedReceipt?.cashTendered}
            changeAmount={pos.lastPrintedReceipt?.changeAmount}
          />
      )}
    </div>
  );
}
