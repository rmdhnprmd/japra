import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState } from "./indexedDb";
import { getSecurityState, idbDelete, idbGetAll, idbPut, setSecurityState } from "./indexedDb";
import {
  pollSyncBatchStatus,
  syncPosOfflineBatch,
  type PosCredentials,
} from "./posApiClient";
import { generateUuidV7 } from "@japra/shared";

export const LEASE_STATE_KEY = "lease_and_clock_state";
const IN_FLIGHT_SYNC_BATCH_KEY = "in_flight_sync_batch";

interface InFlightSyncBatchState {
  batchId: string;
  batchKey: string;
  firstItemUuid: string;
}

export function computeRetryDelayMs(attempt: number): number {
  const baseMs = Math.min(300_000, 5_000 * 2 ** Math.min(6, attempt));
  const jitterMs = Math.floor(1_000 + Math.random() * 9_000);
  return baseMs + jitterMs;
}

export async function reconcileOrdersFromServerIds(
  committedIds: readonly string[],
  resolvedIds: readonly string[],
  quarantinedIds: readonly string[],
): Promise<number> {
  const ackSet = new Set([...committedIds, ...resolvedIds, ...quarantinedIds]);
  if (ackSet.size === 0) return 0;

  const orders = await idbGetAll<OfflineOrderRecord>("offline_orders");
  let removed = 0;

  for (const order of orders) {
    if (ackSet.has(order.client_generated_uuid) && order.sync_status === "PENDING_SYNC") {
      await idbDelete("offline_orders", order.client_generated_uuid);
      removed += 1;
    }
  }
  return removed;
}

export interface BatchSyncOutcome {
  syncedCount: number;
  failedReason?: string;
  decommissioned?: boolean;
  hardSuspended?: boolean;
  clockTampered?: boolean;
}

export async function executeSingleBatchSync(
  creds: PosCredentials,
  leaseState: PosStoredLeaseState,
): Promise<BatchSyncOutcome> {
  const pendingShifts = (await idbGetAll<OfflineShiftRecord>("offline_shifts")).filter(
    (s) => s.sync_status === "PENDING_SYNC",
  );
  const pendingOrders = (await idbGetAll<OfflineOrderRecord>("offline_orders")).filter(
    (o) => o.sync_status === "PENDING_SYNC",
  );

  if (pendingShifts.length === 0 && pendingOrders.length === 0) {
    return { syncedCount: 0 };
  }

  const chunkOrders = pendingOrders.slice(0, 25);
  const headUuid = chunkOrders[0]?.client_generated_uuid ?? pendingShifts[0]?.client_generated_uuid ?? "";
  const inFlight = await getSecurityState<InFlightSyncBatchState | null>(IN_FLIGHT_SYNC_BATCH_KEY);

  let batchId: string | undefined;

  if (inFlight && inFlight.firstItemUuid === headUuid && inFlight.batchId) {
    batchId = inFlight.batchId;
  } else {
    const batchKey = generateUuidV7();
    const effectiveNowIso = new Date(Date.now() + (leaseState.manual_clock_offset_ms || 0)).toISOString();

    const shiftPayload = pendingShifts.map((s) => ({
      client_generated_uuid: s.client_generated_uuid,
      opening_cash_float: s.opening_cash_float,
      is_cover_shift: s.is_cover_shift,
      cover_shift_reason: s.cover_shift_reason,
      opened_at: s.opened_at,
      status: s.status,
      actual_closing_cash: s.actual_closing_cash,
      variance_resolution: s.variance_resolution,
      closed_at: s.closed_at,
      cash_movements: s.cash_movements,
    }));

    const orderPayload = chunkOrders.map((o) => ({
      client_generated_uuid: o.client_generated_uuid,
      pos_shift_client_uuid: o.pos_shift_id,
      pos_shift_id: o.pos_shift_id,
      receipt_number: o.receipt_number,
      customer_id: o.customer_id ?? null,
      payment_method: o.payment_method,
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
        discount_amount: 0,
        line_total: l.line_total,
      })),
    }));

    const voidsPayload = chunkOrders
      .filter((o) => Boolean(o.offline_voided_at))
      .map((o) => ({
        client_generated_uuid: generateUuidV7(),
        order_client_uuid: o.client_generated_uuid,
        authorizer_user_id: o.offline_void_authorizer_id,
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
      for (const o of chunkOrders) {
        await idbPut<OfflineOrderRecord>("offline_orders", {
          ...o,
          sync_attempts: o.sync_attempts + 1,
          last_error: res.data.user_message ?? res.data.message ?? "Sync gagal",
        });
      }
      return { syncedCount: 0, failedReason: res.data.user_message ?? res.data.message ?? "Sinkronisasi gagal." };
    }

    batchId = res.data.batch_id ?? res.data.data?.batch_id;
    if (batchId) {
      await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, {
        batchId,
        batchKey,
        firstItemUuid: headUuid,
      } satisfies InFlightSyncBatchState);
      await new Promise((r) => setTimeout(r, 650));
    }
  }

  // Delete-After-Commit: only purge IndexedDB records confirmed in backend reconciliation arrays!
  if (!batchId) return { syncedCount: 0 };
  const statusRes = await pollSyncBatchStatus(creds, batchId);
  if (statusRes.status === 404) {
    await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
    return { syncedCount: 0 };
  }
  if (statusRes.ok && statusRes.data.data) {
    if (statusRes.data.data.status === "RECEIVED" || statusRes.data.data.status === "PROCESSING") {
      return { syncedCount: 0 };
    }
    await setSecurityState(IN_FLIGHT_SYNC_BATCH_KEY, null);
    const {
      committed_client_uuids,
      resolved_client_uuids,
      quarantined_acknowledged_uuids,
      failed_items,
    } = statusRes.data.data;

    const removed = await reconcileOrdersFromServerIds(
      committed_client_uuids,
      resolved_client_uuids,
      quarantined_acknowledged_uuids,
    );

    if (pendingShifts.length > 0 && failed_items.length === 0) {
      for (const s of pendingShifts) {
        await idbPut<OfflineShiftRecord>("offline_shifts", { ...s, sync_status: "SYNCED_COMMITTED" });
      }
    }

    const failedSet = new Map(failed_items.map((f) => [f.client_generated_uuid, f.failure_reason]));
    for (const o of chunkOrders) {
      const err = failedSet.get(o.client_generated_uuid);
      if (err) {
        await idbPut<OfflineOrderRecord>("offline_orders", {
          ...o,
          sync_attempts: o.sync_attempts + 1,
          last_error: err,
        });
      }
    }

    return {
      syncedCount: removed,
      ...(failed_items.length > 0
        ? { failedReason: `${failed_items.length} struk memerlukan perhatian di Sync Resolution Center ERP.` }
        : {}),
    };
  }

  return { syncedCount: 0 };
}
