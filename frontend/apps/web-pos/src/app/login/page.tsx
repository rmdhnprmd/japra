"use client";

import { PosAuthShell } from "@/components/pos/auth/PosAuthShell";
import { PosLoginHeader } from "@/components/pos/auth/PosLoginHeader";
import { PosLoginModeTabs } from "@/components/pos/auth/PosLoginModeTabs";
import { PosManagerLoginForm } from "@/components/pos/auth/PosManagerLoginForm";
import { PosMfaVerifyForm } from "@/components/pos/auth/PosMfaVerifyForm";
import { PosOfflineSwitchPanel } from "@/components/pos/auth/PosOfflineSwitchPanel";
import { PosStaffLoginForm } from "@/components/pos/auth/PosStaffLoginForm";
import { PosUnpairedCashierAlert } from "@/components/pos/auth/PosUnpairedCashierAlert";
import { useOfflineCashierSwitch } from "@/components/pos/auth/useOfflineCashierSwitch";
import { usePosLoginFlow } from "@/components/pos/auth/usePosLoginFlow";
import { DevicePairingCard } from "@/components/pos/DevicePairingCard";
import { PosAlert, PosCard, PosLoadingCard } from "@/components/pos/ui";
import { usePosSession } from "@/lib/pos/PosSessionContext";

export default function PosLoginPage() {
  const pos = usePosSession();
  const offlineSwitch = useOfflineCashierSwitch();
  const {
    showLoginForm,
    mode,
    busy,
    error,
    unpairedCashierNotice,
    mfaRequired,
    authInfo,
    switchMode,
    handleStaffLogin,
    handleEmailLogin,
    handleMfaVerify,
    cancelMfa,
    cancelPairing,
    completePairing,
  } = usePosLoginFlow();

  if (!showLoginForm) {
    return (
      <PosAuthShell>
        <PosLoadingCard
          title="Memeriksa sesi terminal..."
          subtitle="Menyelaraskan status kasir & perangkat"
          className="w-full max-w-md py-10 shadow-[var(--shadow-elevated)]"
        />
      </PosAuthShell>
    );
  }

  if (authInfo) {
    return (
      <PosAuthShell>
        <DevicePairingCard
          isTrial={authInfo.isTrial}
          isTa={authInfo.isTa}
          onCancel={cancelPairing}
          onPaired={completePairing}
        />
      </PosAuthShell>
    );
  }

  return (
    <PosAuthShell>
      <PosCard padding="lg" className="w-full max-w-md shadow-[var(--shadow-elevated)]">
        <PosLoginHeader isOnline={pos.isOnline} />

        {offlineSwitch.canOfflineSwitch ? <PosOfflineSwitchPanel state={offlineSwitch} /> : null}

        {!pos.isOnline ? (
          <PosAlert tone="warning" title="Mode Offline — Login Online Tidak Tersedia" className="mt-4">
            {offlineSwitch.canOfflineSwitch
              ? "Gunakan panel Ganti Kasir Offline di atas dengan PIN 6-digit lokal, atau tunggu hingga koneksi server pulih."
              : "Perangkat sedang offline dan belum memiliki sesi lokal tersimpan. Hubungkan internet untuk login pertama kali."}
          </PosAlert>
        ) : null}

        <div className={!pos.isOnline ? "opacity-55" : undefined}>
          <PosLoginModeTabs mode={mode} disabled={!pos.isOnline} onSelectMode={switchMode} />

          {error ? (
            <PosAlert tone="danger" className="mt-4">
              {error}
            </PosAlert>
          ) : null}

          {unpairedCashierNotice ? (
            <PosUnpairedCashierAlert
              disabled={!pos.isOnline}
              onOpenManagerLogin={() => switchMode("email")}
            />
          ) : null}

          <div className="mt-5">
            {mode === "staff" ? (
              <PosStaffLoginForm busy={busy} disabled={!pos.isOnline} onSubmit={handleStaffLogin} />
            ) : mfaRequired ? (
              <PosMfaVerifyForm busy={busy} onSubmit={handleMfaVerify} onBack={cancelMfa} />
            ) : (
              <PosManagerLoginForm busy={busy} disabled={!pos.isOnline} onSubmit={handleEmailLogin} />
            )}
          </div>
        </div>
      </PosCard>
    </PosAuthShell>
  );
}
