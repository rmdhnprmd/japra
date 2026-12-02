import type { OfflineOrderRecord, OfflineShiftRecord } from "./indexedDb";
import { idbDelete, idbGetAll, idbPut, setSecurityState } from "./indexedDb";
import { extractPosApiError, pollSyncBatchStatus, type PosCredentials } from "./posApiClient";
import type { BatchSyncOutcome } from "./posSyncWorker";

const POLL_DELAYS_MS = [250, 500, 1_000, 1_500, 2_000] as const;

export async function reconcileOrdersFromServerIds(
  committedIds: readonly string[],
  resolvedIds: readonly string[],
  quarantinedIds: readonly string[],
  acknowledgedVoidOrderUuids: readonly string[] = [],
): Promise<number> {
  const ackSet = new Set([...committedIds, ...resolvedIds, ...quarantinedIds]);
  const voidAckSet = new Set(acknowledgedVoidOrderUuids);
  if (ackSet.size === 0 && voidAckSet.size === 0) return 0;

  const orders = await idbGetAll<OfflineOrderRecord>("offline_orders");
  let removed = 0;

  for (const order of orders) {
    const hasPendingVoid = order.offline_void_sync_status === "PENDING_SYNC";
    if (hasPendingVoid) {
      if (voidAckSet.has(order.client_generated_uuid)) {
        await idbDelete("offline_orders", order.client_generated_uuid);
        removed += 1;
      } else if (ackSet.has(order.client_generated_uuid) && !order.sale_synced) {
        await idbPut<OfflineOrderRecord>("offline_orders", { ...order, sale_synced: true });
      }
      continue;
    }

    if (ackSet.has(order.client_generated_uuid) && order.sync_status === "PENDING_SYNC") {
      await idbDelete("offline_orders", order.client_generated_uuid);
      removed += 1;
    }
  }
  return removed;
}

export async function countRemainingPending(): Promise<number> {
  const [shifts, orders] = await Promise.all([
    idbGetAll<OfflineShiftRecord>("offline_shifts"),
    idbGetAll<OfflineOrderRecord>("offline_orders"),
  ]);
  const pendingShifts = shifts.filter((s) => s.sync_status === "PENDING_SYNC").length;
  const pendingOrders = orders.filter(
    (o) => o.sync_status === "PENDING_SYNC" || o.offline_void_sync_status === "PENDING_SYNC",
  ).length;
  return pendingShifts + pendingOrders;
}

export async function pollAndReconcileBatch(params: {
  creds: PosCredentials;
  pollTargetId: string;
  inFlightIsValid: boolean;
  inFlightKey: string;
  sentShiftUuids: readonly string[];
  sentVoidOrderUuids: readonly string[];
  chunkSaleOrders: readonly OfflineOrderRecord[];
  chunkVoidOrders: readonly OfflineOrderRecord[];
}): Promise<BatchSyncOutcome> {
  const {
    creds, pollTargetId, inFlightIsValid, inFlightKey,
    sentShiftUuids, sentVoidOrderUuids, chunkSaleOrders, chunkVoidOrders,
  } = params;

  for (let attempt = 0; attempt < POLL_DELAYS_MS.length; attempt += 1) {
    const delay = POLL_DELAYS_MS[attempt] ?? 1_000;
    if (attempt > 0 || !inFlightIsValid) {
      await new Promise((r) => setTimeout(r, delay));
    }

    const statusRes = await pollSyncBatchStatus(creds, pollTargetId);
    if (statusRes.networkError) return { syncedCount: 0, offline: true };
    if (statusRes.status === 401) {
      return {
        syncedCount: 0,
        unauthorized: true,
        failedReason: "Sesi login berakhir (401). Masuk ulang di halaman Login untuk menyinkronkan antrean.",
      };
    }
    if (statusRes.status === 404) {
      await setSecurityState(inFlightKey, null);
      return { syncedCount: 0, hasRemainingPending: (await countRemainingPending()) > 0 };
    }
    if (!statusRes.ok || !statusRes.data.data) {
      return {
        syncedCount: 0,
        failedReason: extractPosApiError(
          statusRes.data,
          `Server gagal memproses status sinkronisasi (HTTP ${statusRes.status || 500}).`,
        ),
      };
    }

    const batchStatus = statusRes.data.data.status;
    if (batchStatus === "RECEIVED" || batchStatus === "PROCESSING") continue;

    await setSecurityState(inFlightKey, null);
    const {
      committed_client_uuids,
      resolved_client_uuids,
      quarantined_acknowledged_uuids,
      failed_items,
    } = statusRes.data.data;

    const failedOrderUuids = new Set(failed_items.map((f) => f.client_generated_uuid));
    const ackVoidOrderUuids = sentVoidOrderUuids.filter((uuid) => !failedOrderUuids.has(uuid));

    const removedOrders = await reconcileOrdersFromServerIds(
      committed_client_uuids,
      resolved_client_uuids,
      quarantined_acknowledged_uuids,
      ackVoidOrderUuids,
    );

    let syncedShiftsCount = 0;
    if (sentShiftUuids.length > 0 && failed_items.length === 0) {
      const sentShiftSet = new Set(sentShiftUuids);
      const latestShifts = await idbGetAll<OfflineShiftRecord>("offline_shifts");
      for (const s of latestShifts) {
        if (!sentShiftSet.has(s.client_generated_uuid) || s.sync_status !== "PENDING_SYNC") continue;
        await idbPut<OfflineShiftRecord>("offline_shifts", {
          ...s,
          cash_movements: s.cash_movements.map((m) => ({ ...m, synced: true })),
          sync_status: "SYNCED_COMMITTED",
        });
        syncedShiftsCount += 1;
      }
    }

    const failedMap = new Map(failed_items.map((f) => [f.client_generated_uuid, f.failure_reason]));
    for (const o of [...chunkSaleOrders, ...chunkVoidOrders]) {
      const err = failedMap.get(o.client_generated_uuid);
      if (err) {
        await idbPut<OfflineOrderRecord>("offline_orders", {
          ...o,
          sync_attempts: o.sync_attempts + 1,
          last_error: err,
        });
      }
    }

    const remaining = await countRemainingPending();
    return {
      syncedCount: removedOrders + syncedShiftsCount,
      syncedShiftsCount,
      hasRemainingPending: remaining > 0,
      ...(failed_items.length > 0
        ? { failedReason: `${failed_items.length} struk memerlukan perhatian di Sync Resolution Center ERP.` }
        : {}),
    };
  }

  return {
    syncedCount: 0,
    stillProcessing: true,
    hasRemainingPending: (await countRemainingPending()) > 0,
  };
}
