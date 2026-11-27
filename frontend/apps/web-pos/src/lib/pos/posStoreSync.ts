import type { PosBootstrapDto, PosCatalogProductDto } from "@japra/api-contract";
import {
  getSecurityState,
  idbDelete,
  idbGetAll,
  idbPut,
  type HeldBillRecord,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import { LEASE_STATE_KEY } from "./posSyncWorker";

export interface LoadedPosStoreState {
  catalog: PosCatalogProductDto[];
  heldBills: HeldBillRecord[];
  verifiers: StoredPinVerifierRecord[];
  storedLease: PosStoredLeaseState | null;
  activeShift: OfflineShiftRecord | null;
  pendingShifts: OfflineShiftRecord[];
  pendingOrders: OfflineOrderRecord[];
  shiftOrders: OfflineOrderRecord[];
}

export async function loadAndReconcilePosStores(
  snap?: PosBootstrapDto | null,
  snapIsFresh = false,
): Promise<LoadedPosStoreState> {
  const [cat, shiftsRaw, ordersRaw, bills, pins, storedLease] = await Promise.all([
    idbGetAll<PosCatalogProductDto>("catalog_items"),
    idbGetAll<OfflineShiftRecord>("offline_shifts"),
    idbGetAll<OfflineOrderRecord>("offline_orders"),
    idbGetAll<HeldBillRecord>("held_bills"),
    idbGetAll<StoredPinVerifierRecord>("pin_verifiers"),
    getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY),
  ]);

  let shifts: OfflineShiftRecord[] = shiftsRaw.map((s) => ({
    ...s,
    opening_cash_float: Number(s.opening_cash_float) || 0,
    expected_closing_cash:
      s.expected_closing_cash !== undefined && s.expected_closing_cash !== null
        ? Number(s.expected_closing_cash)
        : s.expected_closing_cash,
    actual_closing_cash:
      s.actual_closing_cash !== undefined && s.actual_closing_cash !== null
        ? Number(s.actual_closing_cash)
        : s.actual_closing_cash,
    cash_movements: (s.cash_movements ?? []).map((m) => ({
      ...m,
      amount: Number(m.amount) || 0,
    })),
  }));
  let orders = ordersRaw;

  // DATA-2: Reconcile locally opened shift's client UUID to canonical server shift.id once synced,
  // and refresh numeric/metadata fields when online bootstrap matches an existing open shift.
  const remoteActive = snap?.active_shift ?? null;
  const openLocal = shifts.find((s) => s.status === "OPEN") ?? null;

  if (openLocal && remoteActive) {
    const sameShift =
      openLocal.id === remoteActive.id ||
      openLocal.client_generated_uuid === remoteActive.client_generated_uuid;

    if (sameShift) {
      const oldLocalId = openLocal.id;
      const reconciledShift: OfflineShiftRecord = {
        ...openLocal,
        ...remoteActive,
        id: remoteActive.id,
        opening_cash_float: Number(remoteActive.opening_cash_float ?? openLocal.opening_cash_float) || 0,
        cashier_name: remoteActive.cashier_name ?? openLocal.cashier_name ?? null,
        client_generated_uuid: remoteActive.client_generated_uuid ?? openLocal.client_generated_uuid,
        cash_movements: openLocal.cash_movements,
        sync_status: openLocal.cash_movements.some((m) => m.synced === false)
          ? "PENDING_SYNC"
          : "SYNCED_COMMITTED",
      };
      if (oldLocalId !== remoteActive.id) {
        await idbDelete("offline_shifts", oldLocalId);
      }
      if (oldLocalId !== remoteActive.id || snapIsFresh) {
        await idbPut("offline_shifts", reconciledShift);
      }
      shifts = shifts.map((s) => (s.id === oldLocalId ? reconciledShift : s));

      if (oldLocalId !== remoteActive.id) {
        const migratedOrders: OfflineOrderRecord[] = [];
        for (const o of orders) {
          if (o.pos_shift_id === oldLocalId) {
            const updated: OfflineOrderRecord = {
              ...o,
              pos_shift_id: remoteActive.id,
              pos_shift_client_uuid: o.pos_shift_client_uuid ?? reconciledShift.client_generated_uuid,
            };
            await idbPut("offline_orders", updated);
            migratedOrders.push(updated);
          } else {
            migratedOrders.push(o);
          }
        }
        orders = migratedOrders;
      }
    }
  } else if (openLocal && snapIsFresh && !remoteActive && openLocal.sync_status === "SYNCED_COMMITTED") {
    const closedLocally: OfflineShiftRecord = { ...openLocal, status: "CLOSED" };
    await idbPut("offline_shifts", closedLocally);
    shifts = shifts.map((s) => (s.id === openLocal.id ? closedLocally : s));
  }

  if (snapIsFresh && snap?.shift_orders) {
    const serverVoidedUuids = new Set(
      snap.shift_orders.filter((o) => o.is_voided).map((o) => o.client_generated_uuid),
    );
    if (serverVoidedUuids.size > 0) {
      const remaining: OfflineOrderRecord[] = [];
      for (const o of orders) {
        if (
          o.offline_void_sync_status === "PENDING_SYNC" &&
          serverVoidedUuids.has(o.client_generated_uuid)
        ) {
          await idbDelete("offline_orders", o.client_generated_uuid);
        } else {
          remaining.push(o);
        }
      }
      orders = remaining;
    }
  }

  const refreshedOpenLocal = shifts.find((s) => s.status === "OPEN") ?? null;
  const matchingLocalClosedForRemote = remoteActive
    ? shifts.find(
        (s) =>
          s.status !== "OPEN" &&
          (s.id === remoteActive.id ||
            s.client_generated_uuid === (remoteActive.client_generated_uuid ?? remoteActive.id)),
      )
    : undefined;

  const activeShift: OfflineShiftRecord | null = refreshedOpenLocal
    ? refreshedOpenLocal
    : remoteActive && !matchingLocalClosedForRemote
      ? {
          ...remoteActive,
          opening_cash_float: Number(remoteActive.opening_cash_float) || 0,
          client_generated_uuid: remoteActive.client_generated_uuid ?? remoteActive.id,
          cash_movements: [],
          sync_status: "SYNCED_COMMITTED",
        }
      : null;

  const pendingShifts = shifts.filter((s) => s.sync_status === "PENDING_SYNC");
  const pendingOrders = orders.filter(
    (o) => o.sync_status === "PENDING_SYNC" || o.offline_void_sync_status === "PENDING_SYNC",
  );

  let shiftOrders: OfflineOrderRecord[] = [];
  if (activeShift) {
    const activeShiftKeys = new Set([activeShift.id, activeShift.client_generated_uuid]);
    const serverOrders: OfflineOrderRecord[] = (snap?.shift_orders ?? []).map((o) => ({
      ...o,
      pos_shift_id: o.pos_shift_id ?? activeShift.id,
      pos_shift_client_uuid: activeShift.client_generated_uuid,
      sale_synced: true,
      sync_status: "SYNCED_COMMITTED",
      sync_attempts: 0,
    }));

    const mergedMap = new Map<string, OfflineOrderRecord>();
    for (const o of serverOrders) {
      mergedMap.set(o.client_generated_uuid, o);
    }
    for (const o of orders) {
      const belongsToActiveShift =
        activeShiftKeys.has(o.pos_shift_id) ||
        (o.pos_shift_client_uuid ? activeShiftKeys.has(o.pos_shift_client_uuid) : false);
      if (belongsToActiveShift) {
        mergedMap.set(o.client_generated_uuid, o);
      }
    }
    shiftOrders = Array.from(mergedMap.values()).sort((a, b) =>
      (b.transaction_timestamp ?? "").localeCompare(a.transaction_timestamp ?? ""),
    );
  }

  return {
    catalog: cat,
    heldBills: [...bills].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    verifiers: pins,
    storedLease,
    activeShift,
    pendingShifts,
    pendingOrders,
    shiftOrders,
  };
}
