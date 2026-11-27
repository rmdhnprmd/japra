"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { verifyPinPbkdf2Offline } from "./crypto";
import { setSecurityState, type PosStoredLeaseState, type StoredPinVerifierRecord } from "./indexedDb";
import { calibrateOfflineClock } from "./leaseGuard";
import { type PosCredentials } from "./posApiClient";
import { LEASE_STATE_KEY } from "./posSyncWorker";

const BOOTSTRAP_KEY = "pos_bootstrap_snapshot";
const CREDS_KEY = "pos_device_credentials";

interface UsePosTerminalAuthOptions {
  credentials: PosCredentials;
  setCredentials: React.Dispatch<React.SetStateAction<PosCredentials>>;
  bootstrap: PosBootstrapDto | null;
  setBootstrap: React.Dispatch<React.SetStateAction<PosBootstrapDto | null>>;
  verifiers: StoredPinVerifierRecord[];
  leaseState: PosStoredLeaseState;
  setLeaseState: React.Dispatch<React.SetStateAction<PosStoredLeaseState>>;
  isOnline: boolean;
  setIsSwitchCashierOpen: React.Dispatch<React.SetStateAction<boolean>>;
  lockSession: () => void;
  unlockSession: () => Promise<void>;
}

export function usePosTerminalAuth({
  credentials,
  setCredentials,
  bootstrap,
  setBootstrap,
  verifiers,
  leaseState,
  setLeaseState,
  isOnline,
  setIsSwitchCashierOpen,
  lockSession,
  unlockSession,
}: UsePosTerminalAuthOptions) {
  const router = useRouter();

  const unlockTerminal = useCallback(
    async (pin: string) => {
      if (!bootstrap) return { ok: false, error: "Sesi belum dimuat." };
      const v = verifiers.find((item) => item.user_id === bootstrap.actor.id);
      if (!v) return { ok: false, error: "Verifier PBKDF2 tidak ditemukan. Gunakan Ganti Kasir." };
      const valid = await verifyPinPbkdf2Offline(pin, v);
      if (!valid) return { ok: false, error: "PIN 6-digit salah." };
      await unlockSession();
      return { ok: true };
    },
    [bootstrap, unlockSession, verifiers],
  );

  const calibrateClock = useCallback(
    async (params: { managerPin: string; eoek: string; targetStoreIsoTime: string }) => {
      const res = await calibrateOfflineClock({ ...params, verifiers, state: leaseState });
      if (!res.ok) return res;
      setLeaseState(res.nextState);
      await setSecurityState(LEASE_STATE_KEY, res.nextState);
      return { ok: true };
    },
    [leaseState, setLeaseState, verifiers],
  );

  const clearStaleDeviceToken = useCallback(async () => {
    const nextCreds: PosCredentials = { deviceId: credentials.deviceId, deviceToken: null };
    setCredentials(nextCreds);
    await setSecurityState(CREDS_KEY, nextCreds);
  }, [credentials.deviceId, setCredentials]);

  const switchCashier = useCallback(async () => {
    if (isOnline || !bootstrap) {
      await clearStaleDeviceToken();
      if (bootstrap) lockSession();
      setIsSwitchCashierOpen(false);
      router.push("/login");
      return;
    }
    setIsSwitchCashierOpen(true);
  }, [bootstrap, clearStaleDeviceToken, isOnline, lockSession, router, setIsSwitchCashierOpen]);

  const switchCashierOffline = useCallback(
    async (targetUserId: string, pin: string) => {
      if (!bootstrap) return { ok: false, error: "Sesi terminal belum dimuat." };
      const candidate = verifiers.find((item) => item.user_id === targetUserId && !item.is_revoked);
      if (!candidate) {
        return { ok: false, error: "Verifier PIN untuk staf ini tidak tersedia atau telah dicabut." };
      }
      const cleanPin = pin.trim();
      if (!/^\d{6}$/.test(cleanPin)) return { ok: false, error: "Masukkan 6 digit PIN POS." };
      const valid = await verifyPinPbkdf2Offline(cleanPin, candidate);
      if (!valid) return { ok: false, error: "PIN 6-digit salah." };

      const isManager = candidate.pin_role === "MANAGER";
      const nextBootstrap: PosBootstrapDto = {
        ...bootstrap,
        actor: {
          id: candidate.user_id,
          full_name: candidate.full_name,
          staff_id: candidate.staff_id,
          roles: isManager ? ["BRANCH_MANAGER"] : ["CASHIER"],
          is_tenant_admin: false,
          is_pure_cashier: !isManager,
        },
      };
      setBootstrap(nextBootstrap);
      await setSecurityState(BOOTSTRAP_KEY, nextBootstrap);
      const nextLease: PosStoredLeaseState = { ...leaseState, offline_actor_switched: true };
      setLeaseState(nextLease);
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      await unlockSession();
      setIsSwitchCashierOpen(false);
      return { ok: true };
    },
    [bootstrap, leaseState, setBootstrap, setIsSwitchCashierOpen, setLeaseState, unlockSession, verifiers],
  );

  const forceOnlineSwitchCashier = useCallback(async () => {
    await clearStaleDeviceToken();
    if (bootstrap) lockSession();
    setIsSwitchCashierOpen(false);
    router.push("/login");
  }, [bootstrap, clearStaleDeviceToken, lockSession, router, setIsSwitchCashierOpen]);

  return {
    unlockTerminal,
    calibrateClock,
    switchCashier,
    switchCashierOffline,
    forceOnlineSwitchCashier,
  };
}
