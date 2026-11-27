"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { useEffect, type MutableRefObject } from "react";
import { idbGetAll, type OfflineOrderRecord, type PosStoredLeaseState } from "./indexedDb";
import { sendPosHeartbeat, type PosCredentials } from "./posApiClient";
import type { PosBootstrapRefreshResult } from "./posContextTypes";
import {
  computeRetryDelayMs,
  reconcileOrdersFromServerIds,
  type BatchSyncOutcome,
} from "./posSyncWorker";
import { usePosActivityAndOnlineListeners } from "./usePosActivityAndOnlineListeners";

interface UsePosSyncLoopOptions {
  credentials: PosCredentials;
  credentialsRef: MutableRefObject<PosCredentials>;
  bootstrap: PosBootstrapDto | null;
  bootstrapRef: MutableRefObject<PosBootstrapDto | null>;
  leaseState: PosStoredLeaseState;
  setLeaseState: React.Dispatch<React.SetStateAction<PosStoredLeaseState>>;
  isOnline: boolean;
  setIsOnline: React.Dispatch<React.SetStateAction<boolean>>;
  pendingQueueCount: number;
  wasOnlineRef: MutableRefObject<boolean>;
  retryAttemptRef: MutableRefObject<number>;
  isIdleLockedRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  lastPersistedActivityAtRef: MutableRefObject<number>;
  setIsIdleLocked: React.Dispatch<React.SetStateAction<boolean>>;
  lockSession: () => void;
  refreshBootstrapWithCreds: (creds: PosCredentials) => Promise<PosBootstrapRefreshResult>;
  reloadLocalStores: (snap?: PosBootstrapDto | null, snapIsFresh?: boolean) => Promise<void>;
  triggerSyncNow: () => Promise<BatchSyncOutcome>;
}

export function usePosSyncLoop({
  credentials,
  credentialsRef,
  bootstrap,
  bootstrapRef,
  leaseState,
  setLeaseState,
  isOnline,
  setIsOnline,
  pendingQueueCount,
  wasOnlineRef,
  retryAttemptRef,
  isIdleLockedRef,
  lastActivityAtRef,
  lastPersistedActivityAtRef,
  setIsIdleLocked,
  lockSession,
  refreshBootstrapWithCreds,
  reloadLocalStores,
  triggerSyncNow,
}: UsePosSyncLoopOptions) {
  usePosActivityAndOnlineListeners({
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
  });

  useEffect(() => {
    const recovered = !wasOnlineRef.current && isOnline;
    wasOnlineRef.current = isOnline;
    if (recovered && credentials.deviceId && pendingQueueCount > 0) {
      retryAttemptRef.current = 0;
      void triggerSyncNow();
    }
  }, [credentials.deviceId, isOnline, pendingQueueCount, retryAttemptRef, triggerSyncNow, wasOnlineRef]);

  useEffect(() => {
    if (!credentials.deviceId) return;

    if (!isOnline) {
      let failedProbes = 0;
      let timerId: number | null = null;
      let stopped = false;

      const scheduleNextProbe = () => {
        if (stopped) return;
        const intervalMs = failedProbes < 6 ? 5_000 : 10_000;
        timerId = window.setTimeout(() => void runProbe(), intervalMs);
      };

      const runProbe = async () => {
        if (stopped) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          scheduleNextProbe();
          return;
        }
        const res = await refreshBootstrapWithCreds(credentialsRef.current);
        if (stopped) return;
        if (res.ok) {
          retryAttemptRef.current = 0;
          void triggerSyncNow();
          return;
        }
        failedProbes += 1;
        scheduleNextProbe();
      };

      const onVisibilityOrFocus = () => {
        if (document.visibilityState === "visible" && navigator.onLine) {
          if (timerId !== null) window.clearTimeout(timerId);
          void runProbe();
        }
      };

      scheduleNextProbe();
      window.addEventListener("focus", onVisibilityOrFocus);
      document.addEventListener("visibilitychange", onVisibilityOrFocus);

      return () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
        window.removeEventListener("focus", onVisibilityOrFocus);
        document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      };
    }

    const runHeartbeat = async () => {
      const allLocalOrders = await idbGetAll<OfflineOrderRecord>("offline_orders");
      const pendingOnly = allLocalOrders.filter(
        (o) => o.sync_status === "PENDING_SYNC" || o.offline_void_sync_status === "PENDING_SYNC",
      );
      const hb = await sendPosHeartbeat(credentials, {
        client_time_utc: new Date(Date.now() + (leaseState.manual_clock_offset_ms || 0)).toISOString(),
        manual_clock_calibrated: leaseState.manual_clock_calibrated,
        pending_queue_count: pendingOnly.length,
        oldest_unsynced_tx_at: pendingOnly[0]?.transaction_timestamp ?? null,
        pending_client_uuids: pendingOnly.map((o) => o.client_generated_uuid).slice(0, 250),
      });
      if (hb.networkError) {
        setIsOnline(false);
        return;
      }
      if (hb.ok && hb.data.data) {
        setIsOnline(true);
        await reconcileOrdersFromServerIds(
          hb.data.data.committed_client_uuids,
          hb.data.data.resolved_client_uuids,
          hb.data.data.quarantined_acknowledged_uuids,
        );
        await reloadLocalStores(bootstrap, false);
      }
    };

    const hbTimer = window.setInterval(() => void runHeartbeat(), 300_000);
    const delayMs = pendingQueueCount > 0 ? computeRetryDelayMs(retryAttemptRef.current) : 60_000;
    const syncTimer = window.setTimeout(() => {
      if (pendingQueueCount > 0) void triggerSyncNow();
    }, delayMs);

    return () => {
      window.clearInterval(hbTimer);
      window.clearTimeout(syncTimer);
    };
  }, [
    bootstrap,
    credentials,
    credentialsRef,
    isOnline,
    leaseState.manual_clock_calibrated,
    leaseState.manual_clock_offset_ms,
    pendingQueueCount,
    refreshBootstrapWithCreds,
    reloadLocalStores,
    retryAttemptRef,
    setIsOnline,
    triggerSyncNow,
  ]);
}
