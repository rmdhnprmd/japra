"use client";

import {
  extractPosApiError,
  loginEmailToPos,
  loginStaffToPos,
  verifyPosMfa,
} from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PosLoginMode } from "./PosLoginModeTabs";
import { usePosLoginSessionGuard } from "./usePosLoginSessionGuard";
import {
  resolveStaffLoginOutcome,
  type PosPairingInfo,
  type PosRoutingPayload,
} from "./loginFlowHelpers";

export type { PosPairingInfo };

/** Orchestrates POS login state, MFA challenge, handoff exchange, and device pairing transitions. */
export function usePosLoginFlow() {
  const router = useRouter();
  const pos = usePosSession();

  const [mode, setMode] = useState<PosLoginMode>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unpairedCashierNotice, setUnpairedCashierNotice] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [authInfo, setAuthInfo] = useState<PosPairingInfo | null>(null);

  const { showLoginForm } = usePosLoginSessionGuard({
    hasActiveLoginTransition: authInfo !== null || busy || mfaRequired,
  });

  function switchMode(nextMode: PosLoginMode) {
    setMode(nextMode);
    setError(null);
    setUnpairedCashierNotice(false);
    if (nextMode === "staff") {
      setMfaRequired(false);
    }
  }

  async function completePairing(deviceId: string, deviceToken: string | null, eoek?: string) {
    await pos.setCredentialsAndReload(deviceId, deviceToken, eoek);
    router.push("/pos/register");
  }

  async function completeAuthenticatedEmailFlow(data: Record<string, unknown>) {
    if (pos.credentials.deviceId) {
      // Clear any previous cashier Bearer device token so bootstrap authenticates via the newly signed-in Email session cookie.
      const bootRes = await pos.setCredentialsAndReload(pos.credentials.deviceId, null);
      if (bootRes.ok) {
        await pos.completeOnlineLogin();
        router.push("/pos/register");
      } else {
        setError(bootRes.error ?? "Gagal memuat sesi terminal POS.");
      }
      return;
    }

    const routing = (data.routing ?? {}) as PosRoutingPayload;
    setAuthInfo({
      isTrial: routing.tenant_status === "TRIAL",
      isTa: Boolean(routing.is_tenant_admin ?? true),
    });
  }

  async function handleStaffLogin(payload: {
    tenant_slug: string;
    staff_id: string;
    credential_mode: "pos_pin" | "password";
    credential: string;
  }) {
    setBusy(true);
    setError(null);
    setUnpairedCashierNotice(false);
    const res = await loginStaffToPos(payload);

    if (!res.ok) {
      setBusy(false);
      setError(extractPosApiError(res.data, "Staff ID atau PIN tidak sesuai."));
      return;
    }

    const outcome = await resolveStaffLoginOutcome({
      routing: (res.data.routing ?? {}) as PosRoutingPayload,
      savedDeviceId: pos.credentials.deviceId,
      savedDeviceToken: pos.credentials.deviceToken,
      onPairedSuccess: completePairing,
    });
    setBusy(false);

    if (outcome.kind === "refresh_and_redirect") {
      const bootRes = await pos.refreshBootstrap();
      if (bootRes.ok) {
        await pos.completeOnlineLogin();
        router.push("/pos/register");
      } else {
        setError(bootRes.error ?? "Gagal memuat sesi terminal POS.");
      }
      return;
    }
    if (outcome.kind === "unpaired_cashier") {
      if (outcome.errorMessage) setError(outcome.errorMessage);
      setUnpairedCashierNotice(true);
      return;
    }
    if (outcome.kind === "needs_pairing") {
      setAuthInfo(outcome.pairingInfo);
    }
  }

  async function handleEmailLogin(payload: { email: string; password: string }) {
    setBusy(true);
    setError(null);
    setUnpairedCashierNotice(false);
    const res = await loginEmailToPos(payload);
    setBusy(false);

    if (!res.ok) {
      setError(extractPosApiError(res.data, "Email atau kata sandi tidak sesuai."));
      return;
    }

    if (res.data.status === "mfa_required") {
      setMfaRequired(true);
      return;
    }

    if (res.data.status === "mfa_setup_required") {
      setError(
        "Akun ini wajib menyelesaikan aktivasi 2FA (TOTP) terlebih dahulu di portal ERP sebelum masuk ke terminal POS.",
      );
      return;
    }

    await completeAuthenticatedEmailFlow(res.data);
  }

  async function handleMfaVerify(code: string) {
    setBusy(true);
    setError(null);
    const res = await verifyPosMfa({ code });
    setBusy(false);

    if (!res.ok) {
      setError(extractPosApiError(res.data, "Kode 2FA tidak valid atau sesi kedaluwarsa."));
      return;
    }

    setMfaRequired(false);
    await completeAuthenticatedEmailFlow(res.data);
  }

  return {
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
    cancelMfa: () => {
      setMfaRequired(false);
      setError(null);
    },
    cancelPairing: () => {
      setAuthInfo(null);
      setError(null);
    },
    completePairing,
  };
}
