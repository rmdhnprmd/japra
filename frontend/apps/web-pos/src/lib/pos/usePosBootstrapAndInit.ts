"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  IDLE_TIMEOUT_MS, persistIdleLockState, readPersistedIdleLockState, shouldLockOnRestore, writeLocalIdleLockState,
} from "./idleLockStorage";
import {
  getSecurityState, idbDelete, idbReplaceAll, saveCatalogSnapshot, setSecurityState,
  type PosStoredLeaseState, type StoredPinVerifierRecord,
} from "./indexedDb";
import {
  exchangePosHandoff, extractPosApiError, extractPosApiRuleCode, fetchPosBootstrap, type PosCredentials,
} from "./posApiClient";
import { DEFAULT_LEASE_STATE, type PosBootstrapRefreshResult } from "./posContextTypes";
import { LEASE_STATE_KEY } from "./posSyncWorker";
import { usePosTabChannel } from "./usePosTabChannel";

const CREDS_KEY = "pos_credentials";
const BOOTSTRAP_KEY = "pos_bootstrap_snapshot";

interface UsePosBootstrapAndInitParams {
  bootstrapRef: MutableRefObject<PosBootstrapDto | null>;
  wasOnlineRef: MutableRefObject<boolean>;
  isIdleLockedRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  lastPersistedActivityAtRef: MutableRefObject<number>;
  setReady: Dispatch<SetStateAction<boolean>>;
  setIsOnline: Dispatch<SetStateAction<boolean>>;
  setCredentials: Dispatch<SetStateAction<PosCredentials>>;
  setBootstrap: Dispatch<SetStateAction<PosBootstrapDto | null>>;
  setLeaseState: Dispatch<SetStateAction<PosStoredLeaseState>>;
  setIsIdleLocked: Dispatch<SetStateAction<boolean>>;
  setDuplicateTabBlocked: Dispatch<SetStateAction<boolean>>;
  setHardSuspendedNotice: Dispatch<SetStateAction<boolean>>;
  setDecommissionedNotice: Dispatch<SetStateAction<boolean>>;
  setSyncBannerError: Dispatch<SetStateAction<string | null>>;
  lockSession: () => void;
  unlockSession: () => Promise<void>;
  reloadLocalStores: (snap?: PosBootstrapDto | null, snapIsFresh?: boolean) => Promise<void>;
}

export function usePosBootstrapAndInit(params: UsePosBootstrapAndInitParams) {
  const {
    bootstrapRef, wasOnlineRef, isIdleLockedRef, lastActivityAtRef, lastPersistedActivityAtRef,
    setReady, setIsOnline, setCredentials, setBootstrap, setLeaseState, setIsIdleLocked,
    setDuplicateTabBlocked, setHardSuspendedNotice, setDecommissionedNotice, setSyncBannerError,
    lockSession, unlockSession, reloadLocalStores,
  } = params;

  usePosTabChannel({ isIdleLockedRef, lastActivityAtRef, setDuplicateTabBlocked });

  const refreshBootstrapWithCreds = useCallback(
    async (creds: PosCredentials): Promise<PosBootstrapRefreshResult> => {
      if (!creds.deviceId) return { ok: false, error: "Perangkat POS belum terikat ke cabang." };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        return { ok: false, offline: true, error: "Koneksi jaringan tidak tersedia." };
      }
      const res = await fetchPosBootstrap(creds, creds.deviceId);
      if (!res.ok || !res.data.data) {
        if (res.networkError) setIsOnline(false);
        else if (res.status === 401) {
          setSyncBannerError("Sesi login berakhir (401). Masuk ulang di halaman Login untuk melanjutkan sinkronisasi.");
        }
        const ruleCode = extractPosApiRuleCode(res.data);
        const error = extractPosApiError(res.data, "Gagal memuat sesi terminal POS.");
        if (ruleCode === "BRANCH_CONTEXT_MISMATCH" || ruleCode === "POS_DEVICE_NOT_REGISTERED") {
          setBootstrap(null);
          await idbDelete("device_security_state", BOOTSTRAP_KEY);
        }
        return { ok: false, offline: Boolean(res.networkError), status: res.status, ruleCode, error };
      }

      setIsOnline(true);
      setSyncBannerError(null);
      const dto = res.data.data;
      setBootstrap(dto);
      setDecommissionedNotice(dto.device.status === "DECOMMISSIONED");
      setHardSuspendedNotice(dto.tenant.status === "HARD_SUSPENDED");
      await setSecurityState(BOOTSTRAP_KEY, dto);
      await saveCatalogSnapshot(dto.catalog);

      const revokedSet = new Set(dto.revoked_manager_ids);
      const pinRecords: StoredPinVerifierRecord[] = [
        ...dto.cashier_pin_verifiers.map((v) => ({ ...v, pin_role: "CASHIER" as const, is_revoked: revokedSet.has(v.user_id) })),
        ...dto.manager_pin_verifiers.map((v) => ({ ...v, pin_role: "MANAGER" as const, is_revoked: revokedSet.has(v.user_id) })),
      ];
      await idbReplaceAll("pin_verifiers", pinRecords);

      const prevLease = (await getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY)) ?? DEFAULT_LEASE_STATE;
      if (prevLease.offline_actor_switched && bootstrapRef.current && dto.actor.id !== bootstrapRef.current.actor.id) {
        lockSession();
        setSyncBannerError(
          `Operator offline (${bootstrapRef.current.actor.full_name}) berbeda dengan sesi server (${dto.actor.full_name}). Verifikasi PIN atau Ganti Kasir untuk melanjutkan.`,
        );
      }
      const nextLease: PosStoredLeaseState = {
        ...prevLease,
        lease: dto.offline_quota_lease,
        last_online_sync_at: dto.server_time_utc,
        last_seen_monotonic_ms: Date.now(),
        manual_clock_offset_ms: 0,
        manual_clock_calibrated: false,
        offline_actor_switched: false,
      };
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      setLeaseState(nextLease);
      await reloadLocalStores(dto, true);
      return { ok: true };
    },
    [
      bootstrapRef, lockSession, reloadLocalStores, setBootstrap, setDecommissionedNotice,
      setHardSuspendedNotice, setIsOnline, setLeaseState, setSyncBannerError,
    ],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const init = async () => {
      const browserOnline = typeof navigator !== "undefined" ? navigator.onLine : false;
      setIsOnline(browserOnline);
      wasOnlineRef.current = browserOnline;
      try {
        const handoff = new URLSearchParams(window.location.search).get("handoff_code");
        let handoffExchanged = false;
        let activeCreds = (await getSecurityState<PosCredentials>(CREDS_KEY)) ?? { deviceId: null, deviceToken: null };
        if (handoff) {
          window.history.replaceState(null, "", window.location.pathname);
          const ex = await exchangePosHandoff({ handoff_code: handoff, device_id: activeCreds.deviceId, sandbox_preview: true });
          if (ex.ok && ex.data.device_id) {
            activeCreds = { deviceId: ex.data.device_id, deviceToken: ex.data.device_bearer_token ?? ex.data.device_token ?? null };
            await setSecurityState(CREDS_KEY, activeCreds);
            handoffExchanged = true;
          } else {
            setSyncBannerError(extractPosApiError(ex.data, "Gagal menukarkan tiket handoff POS. Silakan login ulang."));
          }
        }
        if (cancelled) return;
        setCredentials(activeCreds);

        if (handoffExchanged) {
          await unlockSession();
        } else {
          const now = Date.now();
          const persistedLock = await readPersistedIdleLockState();
          if (cancelled) return;
          if (shouldLockOnRestore(persistedLock, now, IDLE_TIMEOUT_MS)) {
            const activityAt = persistedLock?.lastActivityAt ?? now;
            lastActivityAtRef.current = activityAt;
            isIdleLockedRef.current = true;
            setIsIdleLocked(true);
            if (!persistedLock?.locked) void persistIdleLockState({ locked: true, lastActivityAt: activityAt });
          } else {
            const activityAt = persistedLock ? Math.min(persistedLock.lastActivityAt, now) : now;
            lastActivityAtRef.current = activityAt;
            lastPersistedActivityAtRef.current = persistedLock ? activityAt : now;
            if (!persistedLock) writeLocalIdleLockState({ locked: false, lastActivityAt: activityAt });
          }
        }

        const cachedBoot = await getSecurityState<PosBootstrapDto>(BOOTSTRAP_KEY);
        if (cancelled) return;
        if (cachedBoot) setBootstrap(cachedBoot);
        await reloadLocalStores(cachedBoot, false);
        if (cancelled) return;
        if (cachedBoot) {
          setReady(true);
          if (browserOnline && activeCreds.deviceId) void refreshBootstrapWithCreds(activeCreds);
          return;
        }
        if (browserOnline && activeCreds.deviceId) await refreshBootstrapWithCreds(activeCreds);
      } catch {
        // Keep cached/default state usable
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    void init();
    return () => { cancelled = true; };
  }, [
    isIdleLockedRef, lastActivityAtRef, lastPersistedActivityAtRef, refreshBootstrapWithCreds,
    reloadLocalStores, setBootstrap, setCredentials, setIsIdleLocked,
    setIsOnline, setReady, setSyncBannerError, unlockSession, wasOnlineRef,
  ]);

  return { refreshBootstrapWithCreds };
}
