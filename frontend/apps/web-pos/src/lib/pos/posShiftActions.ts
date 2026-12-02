import type { PosBootstrapDto } from "@japra/api-contract";
import { generateUuidV7, roundRupiah } from "@japra/shared";
import { idbPut, type OfflineOrderRecord, type OfflineShiftRecord } from "./indexedDb";
import {
  closePosShiftOnline,
  extractPosApiError,
  openPosShiftOnline,
  recordCashMovementOnline,
  type PosCredentials,
} from "./posApiClient";

export function computeExpectedShiftClosingCash(
  shift: OfflineShiftRecord,
  shiftOrders: readonly OfflineOrderRecord[],
): number {
  const openingFloat = Number(shift.opening_cash_float) || 0;
  const cashSales = shiftOrders
    .filter((o) => !o.is_voided && o.payment_method === "CASH")
    .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const cashIn = shift.cash_movements
    .filter((m) => m.event_type === "CASH_IN")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  const cashOut = shift.cash_movements
    .filter((m) => m.event_type === "CASH_OUT")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  return roundRupiah(openingFloat + cashSales + cashIn - cashOut);
}

export async function performShiftOpen(params: {
  creds: PosCredentials;
  bootstrap: PosBootstrapDto;
  openingFloat: number;
  isCoverShift: boolean;
  coverShiftReason: string;
  isOnline: boolean;
  effectiveNowIso: string;
}): Promise<{ ok: true; shift: OfflineShiftRecord; offlineFallback?: boolean } | { ok: false; message: string }> {
  const clientUuid = generateUuidV7();
  let offlineFallback = false;

  if (params.isOnline) {
    const res = await openPosShiftOnline(params.creds, {
      client_generated_uuid: clientUuid,
      opening_cash_float: params.openingFloat,
      is_cover_shift: params.isCoverShift,
      cover_shift_reason: params.coverShiftReason || undefined,
      opened_at: params.effectiveNowIso,
    });
    if (res.ok && res.data.data) {
      const s = res.data.data;
      const rec: OfflineShiftRecord = {
        ...s,
        opening_cash_float: Number(s.opening_cash_float ?? params.openingFloat) || 0,
        cashier_name: s.cashier_name ?? params.bootstrap.actor.full_name,
        client_generated_uuid: s.client_generated_uuid ?? clientUuid,
        cash_movements: [],
        sync_status: "SYNCED_COMMITTED",
      };
      await idbPut("offline_shifts", rec);
      return { ok: true, shift: rec };
    }
    if (!res.networkError) {
      return { ok: false, message: extractPosApiError(res.data, "Gagal membuka shift.") };
    }
    offlineFallback = true;
  }

  const expiresAt = params.isCoverShift
    ? new Date(Date.parse(params.effectiveNowIso) + 12 * 3_600_000).toISOString()
    : null;
  const offlineShift: OfflineShiftRecord = {
    id: clientUuid,
    branch_id: params.bootstrap.branch.id,
    branch_name: params.bootstrap.branch.name,
    device_id: params.bootstrap.device.id,
    device_name: params.bootstrap.device.device_name,
    shift_number: `SH-OFF-${clientUuid.slice(-4).toUpperCase()}`,
    client_generated_uuid: clientUuid,
    cashier_user_id: params.bootstrap.actor.id,
    cashier_name: params.bootstrap.actor.full_name,
    is_cover_shift: params.isCoverShift,
    cover_shift_reason: params.isCoverShift ? params.coverShiftReason : null,
    cover_shift_expires_at: expiresAt,
    status: "OPEN",
    opening_cash_float: params.openingFloat,
    opened_at: params.effectiveNowIso,
    cash_movements: [],
    sync_status: "PENDING_SYNC",
  };
  await idbPut("offline_shifts", offlineShift);
  return { ok: true, shift: offlineShift, offlineFallback };
}

export async function performCashMovement(params: {
  creds: PosCredentials;
  shift: OfflineShiftRecord;
  eventType: "CASH_IN" | "CASH_OUT";
  amount: number;
  notes: string;
  actorId?: string | null;
  isOnline: boolean;
  effectiveNowIso: string;
}): Promise<{ ok: true; shift: OfflineShiftRecord; offlineFallback?: boolean; needsSync: boolean } | { ok: false; message: string }> {
  const movementId = generateUuidV7();
  let offlineFallback = false;
  let syncedOnline = false;

  if (params.isOnline && params.shift.sync_status === "SYNCED_COMMITTED") {
    const res = await recordCashMovementOnline(params.creds, params.shift.id, {
      client_generated_uuid: movementId,
      event_type: params.eventType,
      amount: params.amount,
      notes: params.notes,
    });
    if (res.ok) {
      syncedOnline = true;
    } else if (res.networkError) {
      offlineFallback = true;
    } else if (res.status === 404 && params.shift.id === params.shift.client_generated_uuid) {
      syncedOnline = false;
    } else {
      return { ok: false, message: extractPosApiError(res.data, "Gagal mencatat kas laci.") };
    }
  }

  const nextShift: OfflineShiftRecord = {
    ...params.shift,
    cash_movements: [
      ...params.shift.cash_movements,
      {
        client_generated_uuid: movementId,
        event_type: params.eventType,
        amount: params.amount,
        notes: params.notes,
        actor_id: params.actorId ?? params.shift.cashier_user_id,
        created_at: params.effectiveNowIso,
        synced: syncedOnline,
      },
    ],
    sync_status: syncedOnline ? params.shift.sync_status : "PENDING_SYNC",
  };
  await idbPut("offline_shifts", nextShift);
  return { ok: true, shift: nextShift, offlineFallback, needsSync: !syncedOnline };
}

export async function performShiftClose(params: {
  creds: PosCredentials;
  shift: OfflineShiftRecord;
  shiftOrders: readonly OfflineOrderRecord[];
  actualCash: number;
  varianceResolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
  notes: string;
  isOnline: boolean;
  effectiveNowIso: string;
}): Promise<{ ok: true; closedShift: OfflineShiftRecord; wasOffline: boolean; offlineFallback?: boolean } | { ok: false; message: string }> {
  let offlineFallback = false;
  const hasUnsyncedMovements = params.shift.cash_movements.some((m) => m.synced === false);
  const canCloseDirectlyOnline =
    params.isOnline && params.shift.sync_status === "SYNCED_COMMITTED" && !hasUnsyncedMovements;

  if (canCloseDirectlyOnline) {
    const res = await closePosShiftOnline(params.creds, params.shift.id, {
      actual_closing_cash: params.actualCash,
      variance_resolution: params.varianceResolution,
      notes: params.notes || undefined,
    });
    if (res.ok && res.data.data) {
      const closed: OfflineShiftRecord = {
        ...params.shift,
        ...res.data.data,
        sync_status: "SYNCED_COMMITTED",
      };
      await idbPut("offline_shifts", closed);
      return { ok: true, closedShift: closed, wasOffline: false };
    }
    if (res.networkError) {
      offlineFallback = true;
    } else if (res.status === 404 && params.shift.id === params.shift.client_generated_uuid) {
      // Shift UUID not reconciled with server yet — fall back cleanly to offline close & batch sync.
    } else {
      return { ok: false, message: res.data.user_message ?? res.data.message ?? "Gagal menutup register." };
    }
  }

  const expectedClosingCash = computeExpectedShiftClosingCash(params.shift, params.shiftOrders);
  const closedOffline: OfflineShiftRecord = {
    ...params.shift,
    status: "CLOSED",
    expected_closing_cash: expectedClosingCash,
    expected_closing_cash_local: expectedClosingCash,
    actual_closing_cash: params.actualCash,
    variance_resolution: params.varianceResolution,
    closed_at: params.effectiveNowIso,
    sync_status: "PENDING_SYNC",
  };
  await idbPut("offline_shifts", closedOffline);
  return { ok: true, closedShift: closedOffline, wasOffline: true, offlineFallback };
}
