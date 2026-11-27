"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { useEffect, type MutableRefObject } from "react";
import {
  IDLE_LOCK_LOCAL_STORAGE_KEY,
  IDLE_TIMEOUT_MS,
  readLocalIdleLockState,
  writeLocalIdleLockState,
} from "./idleLockStorage";
import { setSecurityState, type PosStoredLeaseState } from "./indexedDb";
import { detectBackwardClockTamper } from "./leaseGuard";
import type { PosCredentials } from "./posApiClient";
import type { PosBootstrapRefreshResult } from "./posContextTypes";
import { LEASE_STATE_KEY, type BatchSyncOutcome } from "./posSyncWorker";

const ACTIVITY_PERSIST_INTERVAL_MS = 15_000;

interface UsePosActivityAndOnlineOptions {
  credentialsRef: MutableRefObject<PosCredentials>;
  bootstrapRef: MutableRefObject<PosBootstrapDto | null>;
  setLeaseState: React.Dispatch<React.SetStateAction<PosStoredLeaseState>>;
  setIsOnline: React.Dispatch<React.SetStateAction<boolean>>;
  retryAttemptRef: MutableRefObject<number>;
  isIdleLockedRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  lastPersistedActivityAtRef: MutableRefObject<number>;
  setIsIdleLocked: React.Dispatch<React.SetStateAction<boolean>>;
  lockSession: () => void;
  refreshBootstrapWithCreds: (creds: PosCredentials) => Promise<PosBootstrapRefreshResult>;
  triggerSyncNow: () => Promise<BatchSyncOutcome>;
}

export function usePosActivityAndOnlineListeners({
  credentialsRef,
  bootstrapRef,
  setLeaseState,
  setIsOnline,
  retryAttemptRef,
  isIdleLockedRef,
  lastActivityAtRef,
  lastPersistedActivityAtRef,
  setIsIdleLocked,
  lockSession,
  refreshBootstrapWithCreds,
  triggerSyncNow,
}: UsePosActivityAndOnlineOptions) {
  useEffect(() => {
    const onUp = () => {
      setIsOnline(true);
      retryAttemptRef.current = 0;
      if (credentialsRef.current.deviceId) {
        void refreshBootstrapWithCreds(credentialsRef.current).then((res) => {
          if (res.ok) void triggerSyncNow();
        });
      }
    };
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);

    const checkIdleExpiry = () => {
      if (
        bootstrapRef.current &&
        !isIdleLockedRef.current &&
        lastActivityAtRef.current > 0 &&
        Date.now() - lastActivityAtRef.current >= IDLE_TIMEOUT_MS
      ) {
        lockSession();
      }
    };

    const bump = () => {
      if (isIdleLockedRef.current) return;
      const now = Date.now();
      lastActivityAtRef.current = now;
      if (now - lastPersistedActivityAtRef.current >= ACTIVITY_PERSIST_INTERVAL_MS) {
        lastPersistedActivityAtRef.current = now;
        writeLocalIdleLockState({ locked: false, lastActivityAt: now });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") checkIdleExpiry();
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== IDLE_LOCK_LOCAL_STORAGE_KEY) return;
      const remote = readLocalIdleLockState();
      if (remote?.locked && !isIdleLockedRef.current) {
        isIdleLockedRef.current = true;
        setIsIdleLocked(true);
      }
    };

    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("storage", onStorage);

    const idleTimer = window.setInterval(() => {
      checkIdleExpiry();
      setLeaseState((prev) => {
        const tampered = detectBackwardClockTamper(prev);
        if (tampered === prev.clock_tampered) return { ...prev, last_seen_monotonic_ms: Date.now() };
        const next = { ...prev, clock_tampered: tampered };
        void setSecurityState(LEASE_STATE_KEY, next);
        return next;
      });
    }, 30_000);

    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(idleTimer);
    };
  }, [
    bootstrapRef,
    credentialsRef,
    isIdleLockedRef,
    lastActivityAtRef,
    lastPersistedActivityAtRef,
    lockSession,
    refreshBootstrapWithCreds,
    retryAttemptRef,
    setIsIdleLocked,
    setIsOnline,
    setLeaseState,
    triggerSyncNow,
  ]);
}
