import { generateUuidV7 } from "@japra/shared";
import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState } from "./indexedDb";
import { getSecurityState, idbGetAll, idbPut, setSecurityState } from "./indexedDb";
import { syncPosOfflineBatch, type PosCredentials } from "./posApiClient";
import { buildSyncBatchPayload } from "./posSyncPayload";
import { pollAndReconcileBatch, reconcileOrdersFromServerIds } from "./posSyncReconciler";

export { reconcileOrdersFromServerIds };

export const LEASE_STATE_KEY = "lease_and_clock_state";
const IN_FLIGHT_SYNC_BATCH_KEY = "in_flight_sync_batch";
const STALE_IN_FLIGHT_BATCH_MS = 90_000;
const STALE_UNACKED_BATCH_MS = 30_000;

interface InFlightSyncBatchState {
  batchId: string | null;
  batchKey: string;
  firstItemUuid: string;
  createdAt: number;
  sentShiftUuids: string[];
  sentVoidOrderUuids: string[];
}

export function computeRetryDelayMs(attempt: number): number {
  if (attempt <= 0) return 1_500;
  const baseMs = Math.min(90_000, 3_000 * 2 ** Math.min(5, attempt - 1));
  return baseMs + Math.floor(Math.random() * 1_500);
}

export interface BatchSyncOutcome {
  syncedCount: number;
  syncedShiftsCount?: number;
  stillProcessing?: boolean;
  hasRemainingPending?: boolean;
  offline?: boolean;
  unauthorized?: boolean;
  failedReason?: string;
  decommissioned?: boolean;
  hardSuspended?: boolean;
  clockTampered?: boolean;
}

export async function executeSingleBatchSync(
  creds: PosCredentials,
  leaseState: PosStoredLeaseState,
): Promise<BatchSyncOutcome> {
  const [allShifts, allOrders] = await Promise.all([
    idbGetAll<OfflineShiftRecord>("offline_shifts"),
    idbGetAll<OfflineOrderRecord>("offline_orders"),
  ]);

  const pendingShifts = allShifts.filter((s) => s.sync_status === "PENDING_SYNC").slice(0, 25);
  const pendingOrders = allOrders.filter(
    (o) => o.sync_status === "PENDING_SYNC" || o.offline_void_sync_status === "PENDING_SYNC",
  );

  if (pendingShifts.length === 0 && pendingOrders.length === 0) {
    await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
    return { syncedCount: 0, hasRemainingPending: false };
  }

  const chunkSaleOrders = pendingOrders.filter((o) => !o.sale_synced).slice(0, 25);
  const chunkVoidOrders = pendingOrders
    .filter((o) => o.offline_void_sync_status === "PENDING_SYNC")
    .slice(0, 25);

  const headUuid =
    chunkSaleOrders[0]?.client_generated_uuid ??
    chunkVoidOrders[0]?.client_generated_uuid ??
    pendingShifts[0]?.client_generated_uuid ??
    "";

  const rawInFlight = await getSecurityState<InFlightSyncBatchState | null>(IN_FLIGHT_SYNC_BATCH_KEY);
  const nowMs = Date.now();
  const inFlightIsValid = Boolean(
    rawInFlight &&
      rawInFlight.firstItemUuid === headUuid &&
      typeof rawInFlight.createdAt === "number" &&
      (rawInFlight.batchId
        ? nowMs - rawInFlight.createdAt < STALE_IN_FLIGHT_BATCH_MS
        : nowMs - rawInFlight.createdAt < STALE_UNACKED_BATCH_MS),
  );

  if (rawInFlight && !inFlightIsValid) {
    await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
  }

  let pollTargetId: string | undefined;
  let sentShiftUuids: string[] = [];
  let sentVoidOrderUuids: string[] = [];

  if (inFlightIsValid && rawInFlight) {
    pollTargetId = rawInFlight.batchId ?? rawInFlight.batchKey;
    sentShiftUuids = Array.isArray(rawInFlight.sentShiftUuids)
      ? rawInFlight.sentShiftUuids
      : pendingShifts.map((s) => s.client_generated_uuid);
    sentVoidOrderUuids = Array.isArray(rawInFlight.sentVoidOrderUuids)
      ? rawInFlight.sentVoidOrderUuids
      : chunkVoidOrders.map((o) => o.client_generated_uuid);
  } else {
    const batchKey = generateUuidV7();
    const effectiveNowIso = new Date(Date.now() + (leaseState.manual_clock_offset_ms || 0)).toISOString();
    sentShiftUuids = pendingShifts.map((s) => s.client_generated_uuid);
    sentVoidOrderUuids = chunkVoidOrders.map((o) => o.client_generated_uuid);

    await setSecurityState<InFlightSyncBatchState>(IN_FLIGHT_SYNC_BATCH_KEY, {
      batchId: null,
      batchKey,
      firstItemUuid: headUuid,
      createdAt: nowMs,
      sentShiftUuids,
      sentVoidOrderUuids,
    });

    const { shifts, orders, voids } = buildSyncBatchPayload({
      pendingShifts,
      allOrders,
      chunkSaleOrders,
      chunkVoidOrders,
      leaseState,
    });

    const res = await syncPosOfflineBatch(creds, {
      batch_idempotency_key: batchKey,
      client_time_utc: effectiveNowIso,
      manual_clock_calibrated: leaseState.manual_clock_calibrated,
      shifts,
      orders,
      ...(voids.length > 0 ? { voids } : {}),
    });

    if (!res.ok) {
      if (res.networkError) {
        return { syncedCount: 0, offline: true, failedReason: res.data.user_message ?? res.data.message };
      }
      await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
      if (res.status === 401) {
        return {
          syncedCount: 0,
          unauthorized: true,
          failedReason: "Sesi login berakhir (401). Masuk ulang di halaman Login untuk menyinkronkan antrean.",
        };
      }
      const code = res.data.rule_code ?? (res.data as { error?: string }).error ?? "";
      if (code === "POS_DEVICE_DECOMMISSIONED") return { syncedCount: 0, decommissioned: true, failedReason: res.data.user_message ?? res.data.message };
      if (code === "SUBSCRIPTION_HARD_SUSPENDED") return { syncedCount: 0, hardSuspended: true, failedReason: res.data.user_message ?? res.data.message };
      if (code === "DEVICE_CLOCK_TAMPERED") {
        await setSecurityState(LEASE_STATE_KEY, { ...leaseState, clock_tampered: true });
        return { syncedCount: 0, clockTampered: true, failedReason: res.data.user_message ?? res.data.message };
      }
      for (const o of chunkSaleOrders) {
        await idbPut<OfflineOrderRecord>("offline_orders", {
          ...o,
          sync_attempts: o.sync_attempts + 1,
          last_error: res.data.user_message ?? res.data.message ?? "Sync gagal",
        });
      }
      return { syncedCount: 0, failedReason: res.data.user_message ?? res.data.message ?? "Sinkronisasi gagal." };
    }

    const acceptedBatchId = res.data.batch_id ?? res.data.data?.batch_id ?? null;
    pollTargetId = acceptedBatchId ?? batchKey;
    await setSecurityState<InFlightSyncBatchState>(IN_FLIGHT_SYNC_BATCH_KEY, {
      batchId: acceptedBatchId,
      batchKey,
      firstItemUuid: headUuid,
      createdAt: Date.now(),
      sentShiftUuids,
      sentVoidOrderUuids,
    });
  }

  if (!pollTargetId) return { syncedCount: 0 };

  return pollAndReconcileBatch({
    creds,
    pollTargetId,
    inFlightIsValid,
    inFlightKey: IN_FLIGHT_SYNC_BATCH_KEY,
    sentShiftUuids,
    sentVoidOrderUuids,
    chunkSaleOrders,
    chunkVoidOrders,
  });
}
