"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { setSecurityState, type PosStoredLeaseState } from "./indexedDb";
import type { PosCredentials } from "./posApiClient";
import type { PosBootstrapRefreshResult } from "./posContextTypes";
import { executeSingleBatchSync, LEASE_STATE_KEY, type BatchSyncOutcome } from "./posSyncWorker";

interface UsePosSyncRunnerParams {
  credentialsRef: MutableRefObject<PosCredentials>;
  bootstrapRef: MutableRefObject<PosBootstrapDto | null>;
  leaseStateRef: MutableRefObject<PosStoredLeaseState>;
  isSyncingRef: MutableRefObject<boolean>;
  retryAttemptRef: MutableRefObject<number>;
  setIsOnline: Dispatch<SetStateAction<boolean>>;
  setIsSyncing: Dispatch<SetStateAction<boolean>>;
  setLeaseState: Dispatch<SetStateAction<PosStoredLeaseState>>;
  setDecommissionedNotice: Dispatch<SetStateAction<boolean>>;
  setHardSuspendedNotice: Dispatch<SetStateAction<boolean>>;
  setSyncBannerError: Dispatch<SetStateAction<string | null>>;
  refreshBootstrapWithCreds: (creds: PosCredentials) => Promise<PosBootstrapRefreshResult>;
  reloadLocalStores: (snap?: PosBootstrapDto | null, snapIsFresh?: boolean) => Promise<void>;
}

export function usePosSyncRunner(params: UsePosSyncRunnerParams) {
  const {
    credentialsRef, bootstrapRef, leaseStateRef, isSyncingRef, retryAttemptRef,
    setIsOnline, setIsSyncing, setLeaseState, setDecommissionedNotice,
    setHardSuspendedNotice, setSyncBannerError, refreshBootstrapWithCreds, reloadLocalStores,
  } = params;

  return useCallback(async (): Promise<BatchSyncOutcome> => {
    const creds = credentialsRef.current;
    if (!creds.deviceId) return { syncedCount: 0, failedReason: "Perangkat POS belum terikat." };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      return { syncedCount: 0, offline: true };
    }
    if (isSyncingRef.current) return { syncedCount: 0, stillProcessing: true };
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncBannerError(null);
    let totalSynced = 0;
    let totalSyncedShifts = 0;
    let lastOutcome: BatchSyncOutcome = { syncedCount: 0 };

    try {
      for (let chunk = 0; chunk < 20; chunk += 1) {
        const outcome = await executeSingleBatchSync(creds, leaseStateRef.current);
        lastOutcome = outcome;
        if (outcome.offline) { setIsOnline(false); break; }
        if (outcome.decommissioned) setDecommissionedNotice(true);
        if (outcome.hardSuspended) setHardSuspendedNotice(true);
        if (outcome.clockTampered) setLeaseState((prev) => ({ ...prev, clock_tampered: true }));
        if (outcome.failedReason) {
          retryAttemptRef.current += 1;
          setSyncBannerError(outcome.failedReason);
          break;
        }
        totalSynced += outcome.syncedCount;
        totalSyncedShifts += outcome.syncedShiftsCount ?? 0;
        if (outcome.stillProcessing || !outcome.hasRemainingPending || outcome.syncedCount === 0) break;
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }

    if (lastOutcome.offline) return lastOutcome;
    if (totalSynced > 0) {
      retryAttemptRef.current = 0;
      const nextLease: PosStoredLeaseState = {
        ...leaseStateRef.current,
        last_online_sync_at: new Date().toISOString(),
        ...(!lastOutcome.hasRemainingPending ? { offline_closed_shifts_count: 0 } : {}),
      };
      setLeaseState(nextLease);
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      await refreshBootstrapWithCreds(creds);
    } else {
      if (lastOutcome.stillProcessing) retryAttemptRef.current = Math.min(retryAttemptRef.current + 1, 3);
      await reloadLocalStores(bootstrapRef.current, false);
    }
    return { ...lastOutcome, syncedCount: totalSynced, syncedShiftsCount: totalSyncedShifts };
  }, [
    bootstrapRef, credentialsRef, isSyncingRef, leaseStateRef, refreshBootstrapWithCreds,
    reloadLocalStores, retryAttemptRef, setDecommissionedNotice, setHardSuspendedNotice,
    setIsOnline, setIsSyncing, setLeaseState, setSyncBannerError,
  ]);
}
