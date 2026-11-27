import { generateUuidV7 } from "@japra/shared";
import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState } from "./indexedDb";
import { getSecurityState, idbDelete, idbGetAll, idbPut, setSecurityState } from "./indexedDb";
import {
  extractPosApiError,
  pollSyncBatchStatus,
  syncPosOfflineBatch,
  type PosCredentials,
} from "./posApiClient";
import { computeExpectedShiftClosingCash } from "./posCheckoutActions";

export const LEASE_STATE_KEY = "lease_and_clock_state";
const IN_FLIGHT_SYNC_BATCH_KEY = "in_flight_sync_batch";
const STALE_IN_FLIGHT_BATCH_MS = 90_000;
const STALE_UNACKED_BATCH_MS = 30_000;
const POLL_DELAYS_MS = [250, 500, 1_000, 1_500, 2_000] as const;

interface InFlightSyncBatchState {
  batchId: string | null;
  batchKey: string;
  firstItemUuid: string;
  createdAt: number;
  sentShiftUuids: string[];
  sentVoidOrderUuids: string[];
}

export function computeRetryDelayMs(attempt: number): number {
  if (attempt <= 0) {
    return 1_500;
  }
  const baseMs = Math.min(90_000, 3_000 * 2 ** Math.min(5, attempt - 1));
  const jitterMs = Math.floor(Math.random() * 1_500);
  return baseMs + jitterMs;
}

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
        // Protect un-synced offline void when the original sale UUID is acknowledged first.
        await idbPut<OfflineOrderRecord>("offline_orders", {
          ...order,
          sale_synced: true,
        });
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

async function countRemainingPending(): Promise<number> {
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
  const inFlightIsValid =
    rawInFlight &&
    rawInFlight.firstItemUuid === headUuid &&
    typeof rawInFlight.createdAt === "number" &&
    (rawInFlight.batchId
      ? nowMs - rawInFlight.createdAt < STALE_IN_FLIGHT_BATCH_MS
      : nowMs - rawInFlight.createdAt < STALE_UNACKED_BATCH_MS);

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

    // Persist in-flight batch key BEFORE network upload so drop-after-ACK can reconcile idempotently.
    await setSecurityState<InFlightSyncBatchState>(IN_FLIGHT_SYNC_BATCH_KEY, {
      batchId: null,
      batchKey,
      firstItemUuid: headUuid,
      createdAt: nowMs,
      sentShiftUuids,
      sentVoidOrderUuids,
    });

    const shiftPayload = pendingShifts.map((s) => {
      const shiftRelatedOrders = allOrders.filter(
        (o) =>
          o.pos_shift_id === s.id ||
          o.pos_shift_id === s.client_generated_uuid ||
          o.pos_shift_client_uuid === s.client_generated_uuid,
      );
      const expectedClosingCash =
        s.expected_closing_cash_local ??
        s.expected_closing_cash ??
        computeExpectedShiftClosingCash(s, shiftRelatedOrders);
      const unsyncedEvents = s.cash_movements
        .filter((m) => m.synced !== true)
        .map((m) => ({
          client_generated_uuid: m.client_generated_uuid,
          event_type: m.event_type,
          amount: m.amount,
          notes: m.notes,
          actor_id: m.actor_id ?? s.cashier_user_id,
          created_at: m.created_at,
        }));

      return {
        client_generated_uuid: s.client_generated_uuid,
        shift_number: s.shift_number,
        cashier_user_id: s.cashier_user_id,
        opening_cash_float: Number(s.opening_cash_float) || 0,
        expected_closing_cash: expectedClosingCash,
        is_cover_shift: s.is_cover_shift,
        cover_shift_reason: s.cover_shift_reason,
        opened_at: s.opened_at,
        status: s.status,
        actual_closing_cash: s.actual_closing_cash,
        variance_resolution: s.variance_resolution,
        closed_at: s.closed_at,
        events: unsyncedEvents,
      };
    });

    const orderPayload = chunkSaleOrders.map((o) => ({
      client_generated_uuid: o.client_generated_uuid,
      pos_shift_client_uuid: o.pos_shift_client_uuid ?? o.pos_shift_id,
      pos_shift_id: o.pos_shift_id,
      cashier_user_id: o.cashier_user_id ?? undefined,
      receipt_number: o.receipt_number,
      customer_id: o.customer_id ?? null,
      payment_method: o.payment_method,
      order_type: o.order_type ?? "DIRECT",
      order_label: o.order_label ?? null,
      subtotal_amount: o.subtotal_amount,
      discount_amount: o.discount_amount,
      tax_amount: o.tax_amount,
      service_charge_amount: o.service_charge_amount,
      total_amount: o.total_amount,
      transaction_timestamp: o.transaction_timestamp,
      aborted_qris_intent_id: o.aborted_qris_intent_id ?? null,
      manual_clock_calibrated: o.manual_clock_calibrated ?? leaseState.manual_clock_calibrated,
      lines: o.lines.map((l) => ({
        product_id: l.product_id,
        uom_name: l.uom_name,
        qty: l.qty,
        unit_price_snapshot: l.unit_price_snapshot,
        tax_rate_snapshot:
          (l.tax_rate_snapshot ?? 0) > 1 ? (l.tax_rate_snapshot ?? 0) / 100 : (l.tax_rate_snapshot ?? 0),
        discount_amount: l.discount_amount ?? 0,
        line_total: l.line_total,
        note: l.note ?? null,
      })),
    }));

    const voidsPayload = chunkVoidOrders.map((o) => ({
      client_generated_uuid: o.offline_void_uuid ?? generateUuidV7(),
      order_client_uuid: o.client_generated_uuid,
      order_client_generated_uuid: o.client_generated_uuid,
      authorizer_user_id: o.offline_void_authorizer_id,
      authorized_by_user_id: o.offline_void_authorizer_id,
      ...(o.offline_void_authorizer_pin_version !== undefined &&
      o.offline_void_authorizer_pin_version !== null
        ? { authorizer_pin_version: o.offline_void_authorizer_pin_version }
        : {}),
      ...(o.offline_void_requested_by_user_id ?? o.cashier_user_id
        ? { requested_by_user_id: o.offline_void_requested_by_user_id ?? o.cashier_user_id }
        : {}),
      reason: o.offline_void_reason ?? "Offline void",
      voided_at: o.offline_voided_at,
    }));

    const res = await syncPosOfflineBatch(creds, {
      batch_idempotency_key: batchKey,
      client_time_utc: effectiveNowIso,
      manual_clock_calibrated: leaseState.manual_clock_calibrated,
      shifts: shiftPayload,
      orders: orderPayload,
      ...(voidsPayload.length > 0 ? { voids: voidsPayload } : {}),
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
      if (code === "POS_DEVICE_DECOMMISSIONED") {
        return { syncedCount: 0, decommissioned: true, failedReason: res.data.user_message ?? res.data.message };
      }
      if (code === "SUBSCRIPTION_HARD_SUSPENDED") {
        return { syncedCount: 0, hardSuspended: true, failedReason: res.data.user_message ?? res.data.message };
      }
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

  // Delete-After-Commit: poll quickly with escalating delays so commits reconcile in <1s instead of sleeping 6-14s.
  if (!pollTargetId) return { syncedCount: 0 };

  for (let attempt = 0; attempt < POLL_DELAYS_MS.length; attempt += 1) {
    const delay = POLL_DELAYS_MS[attempt] ?? 1_000;
    if (attempt > 0 || !inFlightIsValid) {
      await new Promise((r) => setTimeout(r, delay));
    }

    const statusRes = await pollSyncBatchStatus(creds, pollTargetId);
    if (statusRes.networkError) {
      return { syncedCount: 0, offline: true };
    }
    if (statusRes.status === 401) {
      return {
        syncedCount: 0,
        unauthorized: true,
        failedReason: "Sesi login berakhir (401). Masuk ulang di halaman Login untuk menyinkronkan antrean.",
      };
    }
    if (statusRes.status === 404) {
      await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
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
    if (batchStatus === "RECEIVED" || batchStatus === "PROCESSING") {
      continue;
    }

    await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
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
