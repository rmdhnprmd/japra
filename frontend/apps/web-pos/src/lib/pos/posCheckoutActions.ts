import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosOrderDto,
  PosOrderType,
  ProductCategoryIconKey,
} from "@japra/api-contract";
import { calculatePosCartTotals, generateUuidV7, roundRupiah } from "@japra/shared";
import { encryptAndSignBackupEnvelope, sha256Hex, verifyPinPbkdf2Offline } from "./crypto";
import {
  idbGetAll,
  idbPut,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import { canOfflineVoidOrder, checkOfflineDiscountAllowed, type EvaluatedLeaseGuard } from "./leaseGuard";
import {
  closePosShiftOnline,
  extractPosApiError,
  openPosShiftOnline,
  recordCashMovementOnline,
  voidSameShiftOrderOnline,
  type PosCredentials,
} from "./posApiClient";

export interface CartLine {
  product_id: string;
  sku: string;
  product_name: string;
  uom_name: string;
  conversion_to_base: number;
  qty: number;
  unit_price: number;
  tax_rate: number;
  discount_amount: number;
  note?: string | null;
  image_data_url?: string | null;
  category_icon_key?: ProductCategoryIconKey | null;
  uoms: PosCatalogProductDto["uoms"];
  base_uom: string;
  base_sell_price: number;
}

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

export async function recordLocalOrderSale(params: {
  bootstrap: PosBootstrapDto;
  shift: OfflineShiftRecord;
  lines: readonly CartLine[];
  cartDiscountAmount: number;
  paymentMethod: PosOrderDto["payment_method"];
  orderType?: PosOrderType;
  orderLabel?: string | null;
  customerId?: string | null;
  abortedQrisIntentId?: string | null;
  isOnline: boolean;
  leaseState: PosStoredLeaseState;
  guard: EvaluatedLeaseGuard;
  existingShiftOrders: readonly OfflineOrderRecord[];
}): Promise<{ ok: true; order: OfflineOrderRecord } | { ok: false; message: string }> {
  const totals = calculatePosCartTotals(
    params.lines.map((l) => ({
      qty: l.qty,
      unitPrice: l.unit_price,
      taxRate: l.tax_rate,
      discountAmount: l.discount_amount,
    })),
    {
      cartDiscountAmount: params.cartDiscountAmount,
      serviceChargeRate: params.bootstrap.branch.service_charge_rate,
      isTaxInclusive: params.bootstrap.branch.is_tax_inclusive,
      branchTaxRate: params.bootstrap.branch.tax_rate,
    },
  );

  const shiftDiscUsed = params.existingShiftOrders.reduce((sum, o) => sum + o.discount_amount, 0);
  const discCheck = checkOfflineDiscountAllowed(
    totals.grossSubtotal,
    totals.lineDiscountTotal + totals.cartDiscountTotal,
    shiftDiscUsed,
    params.isOnline,
    params.leaseState,
  );
  if (!discCheck.allowed) {
    return { ok: false, message: discCheck.reason };
  }

  const clientUuid = generateUuidV7();
  const stamp = params.guard.effectiveTimestampIso.slice(2, 10).replace(/-/g, "");
  const seq = clientUuid.slice(-4).toUpperCase();
  const receiptNumber = `POS-${params.bootstrap.branch.code}-${stamp}-${seq}`;

  const order: OfflineOrderRecord = {
    id: clientUuid,
    branch_id: params.bootstrap.branch.id,
    branch_name: params.bootstrap.branch.name,
    pos_shift_id: params.shift.id,
    pos_shift_client_uuid: params.shift.client_generated_uuid,
    shift_number: params.shift.shift_number,
    shift_status: "OPEN",
    device_id: params.bootstrap.device.id,
    cashier_user_id: params.bootstrap.actor.id,
    cashier_name: params.bootstrap.actor.full_name,
    client_generated_uuid: clientUuid,
    receipt_number: receiptNumber,
    payment_method: params.paymentMethod,
    order_type: params.orderType ?? "DIRECT",
    order_label: params.orderLabel?.trim() || null,
    subtotal_amount: totals.netSubtotal,
    discount_amount: roundRupiah(totals.lineDiscountTotal + totals.cartDiscountTotal),
    tax_amount: totals.taxAmount,
    service_charge_amount: totals.serviceChargeAmount,
    total_amount: totals.grandTotal,
    transaction_timestamp: params.guard.effectiveTimestampIso,
    is_offline_origin: !params.isOnline,
    is_voided: false,
    customer_id: params.customerId ?? null,
    aborted_qris_intent_id: params.abortedQrisIntentId ?? null,
    manual_clock_calibrated: params.leaseState.manual_clock_calibrated,
    lines: params.lines.map((l) => ({
      id: generateUuidV7(),
      product_id: l.product_id,
      sku: l.sku,
      product_name: l.product_name,
      uom_name: l.uom_name,
      qty: l.qty,
      unit_price_snapshot: l.unit_price,
      tax_rate_snapshot: l.tax_rate > 1 ? l.tax_rate / 100 : l.tax_rate,
      discount_amount: l.discount_amount,
      line_total: Math.max(0, roundRupiah(l.qty * l.unit_price - l.discount_amount)),
      note: l.note?.trim() || null,
    })),
    sale_synced: false,
    sync_status: "PENDING_SYNC",
    sync_attempts: 0,
  };

  await idbPut("offline_orders", order);
  return { ok: true, order };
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
      // Shift was opened offline and has not yet reconciled its server UUID: queue safely via sync batch.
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

export async function performSameShiftVoid(params: {
  creds: PosCredentials;
  order: OfflineOrderRecord;
  managerPin: string;
  reason: string;
  actorUserId?: string | null;
  isOnline: boolean;
  verifiers: readonly StoredPinVerifierRecord[];
  shiftOrders: readonly OfflineOrderRecord[];
  leaseState: PosStoredLeaseState;
  effectiveNowIso: string;
}): Promise<{ ok: true; offlineFallback?: boolean; needsSync: boolean } | { ok: false; message: string }> {
  let offlineFallback = false;
  if (
    params.isOnline &&
    params.order.sync_status === "SYNCED_COMMITTED" &&
    params.order.offline_void_sync_status !== "PENDING_SYNC"
  ) {
    const res = await voidSameShiftOrderOnline(params.creds, params.order.id, {
      manager_pin: params.managerPin,
      reason: params.reason,
      client_generated_uuid: generateUuidV7(),
    });
    if (res.ok) {
      await idbPut<OfflineOrderRecord>("offline_orders", {
        ...params.order,
        is_voided: true,
        void_reason: params.reason,
        sale_synced: true,
        offline_void_sync_status: "SYNCED_COMMITTED",
        sync_status: "SYNCED_COMMITTED",
      });
      return { ok: true, needsSync: false };
    }
    if (!res.networkError) {
      return { ok: false, message: res.data.user_message ?? res.data.message ?? "Gagal melakukan void." };
    }
    offlineFallback = true;
  }

  const quota = canOfflineVoidOrder(params.shiftOrders, params.order.total_amount, params.leaseState);
  if (!quota.allowed) {
    return { ok: false, message: quota.reason };
  }

  const managers = params.verifiers.filter((v) => v.pin_role === "MANAGER" && !v.is_revoked);
  if (managers.length === 0) {
    return {
      ok: false,
      message: "Verifier PIN Manajer belum tersimpan di perangkat ini. Hubungkan ke server terlebih dahulu.",
    };
  }
  let matched: StoredPinVerifierRecord | null = null;
  for (const m of managers) {
    if (await verifyPinPbkdf2Offline(params.managerPin, m)) {
      matched = m;
      break;
    }
  }
  if (!matched) {
    return { ok: false, message: "PIN Manajer tidak valid atau telah dicabut." };
  }

  const saleAlreadyCommitted =
    params.order.sync_status === "SYNCED_COMMITTED" || Boolean(params.order.sale_synced);

  await idbPut<OfflineOrderRecord>("offline_orders", {
    ...params.order,
    is_voided: true,
    void_reason: params.reason,
    sale_synced: saleAlreadyCommitted,
    offline_void_uuid: params.order.offline_void_uuid ?? generateUuidV7(),
    offline_voided_at: params.effectiveNowIso,
    offline_void_reason: params.reason,
    offline_void_authorizer_id: matched.user_id,
    offline_void_authorizer_pin_version: matched.pin_verifiers_version,
    offline_void_requested_by_user_id: params.actorUserId ?? params.order.cashier_user_id ?? null,
    offline_void_sync_status: "PENDING_SYNC",
    sync_status: "PENDING_SYNC",
  });
  return { ok: true, offlineFallback, needsSync: true };
}

export async function buildEncryptedBackupFile(params: {
  bootstrap: PosBootstrapDto;
  eoek: string;
  leaseState: PosStoredLeaseState;
}): Promise<{ ok: true; filename: string; content: string } | { ok: false; message: string }> {
  const cleanEoek = params.eoek.trim().toUpperCase();
  if (cleanEoek.length !== 16) {
    return { ok: false, message: "Masukkan tepat 16 karakter EOEK perangkat." };
  }
  if (params.leaseState.eoek_hash_sha256) {
    const digest = await sha256Hex(cleanEoek);
    if (digest !== params.leaseState.eoek_hash_sha256) {
      return { ok: false, message: "EOEK tidak sesuai dengan perangkat ini." };
    }
  }

  const pendingOrders = await idbGetAll<OfflineOrderRecord>("offline_orders");
  const pendingShifts = await idbGetAll<OfflineShiftRecord>("offline_shifts");

  const payload = {
    backup_id: generateUuidV7(),
    exported_at: new Date().toISOString(),
    device_id: params.bootstrap.device.id,
    device_name: params.bootstrap.device.device_name,
    branch_id: params.bootstrap.branch.id,
    shifts: pendingShifts,
    orders: pendingOrders,
  };

  const envelope = await encryptAndSignBackupEnvelope(
    payload,
    params.bootstrap.device.server_rsa_public_key,
  );

  return {
    ok: true,
    filename: `${params.bootstrap.device.device_name.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}.japra-pos-backup`,
    content: envelope,
  };
}
