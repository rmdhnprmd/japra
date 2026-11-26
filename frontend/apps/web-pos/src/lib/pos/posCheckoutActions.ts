import type { PosBootstrapDto, PosCatalogProductDto, PosOrderDto } from "@japra/api-contract";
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
  uoms: PosCatalogProductDto["uoms"];
  base_uom: string;
  base_sell_price: number;
}

export async function recordLocalOrderSale(params: {
  bootstrap: PosBootstrapDto;
  shift: OfflineShiftRecord;
  lines: readonly CartLine[];
  cartDiscountAmount: number;
  paymentMethod: PosOrderDto["payment_method"];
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
    shift_number: params.shift.shift_number,
    shift_status: "OPEN",
    device_id: params.bootstrap.device.id,
    cashier_user_id: params.bootstrap.actor.id,
    cashier_name: params.bootstrap.actor.full_name,
    client_generated_uuid: clientUuid,
    receipt_number: receiptNumber,
    payment_method: params.paymentMethod,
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
      line_total: Math.max(0, roundRupiah(l.qty * l.unit_price - l.discount_amount)),
    })),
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
}): Promise<{ ok: true; shift: OfflineShiftRecord } | { ok: false; message: string }> {
  const clientUuid = generateUuidV7();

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
        client_generated_uuid: s.client_generated_uuid ?? clientUuid,
        cash_movements: [],
        sync_status: "SYNCED_COMMITTED",
      };
      await idbPut("offline_shifts", rec);
      return { ok: true, shift: rec };
    }
    if (!res.networkError) {
      return { ok: false, message: res.data.message ?? res.data.error ?? "Gagal membuka shift." };
    }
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
  return { ok: true, shift: offlineShift };
}

export async function performCashMovement(params: {
  creds: PosCredentials;
  shift: OfflineShiftRecord;
  eventType: "CASH_IN" | "CASH_OUT";
  amount: number;
  notes: string;
  isOnline: boolean;
  effectiveNowIso: string;
}): Promise<{ ok: true; shift: OfflineShiftRecord } | { ok: false; message: string }> {
  const movementId = generateUuidV7();
  if (params.isOnline && params.shift.sync_status === "SYNCED_COMMITTED") {
    const res = await recordCashMovementOnline(params.creds, params.shift.id, {
      client_generated_uuid: movementId,
      event_type: params.eventType,
      amount: params.amount,
      notes: params.notes,
    });
    if (!res.ok && !res.networkError) {
      return { ok: false, message: "Gagal mencatat kas laci." };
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
        created_at: params.effectiveNowIso,
      },
    ],
  };
  await idbPut("offline_shifts", nextShift);
  return { ok: true, shift: nextShift };
}

export async function performShiftClose(params: {
  creds: PosCredentials;
  shift: OfflineShiftRecord;
  actualCash: number;
  varianceResolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
  notes: string;
  isOnline: boolean;
  effectiveNowIso: string;
}): Promise<{ ok: true; closedShift: OfflineShiftRecord; wasOffline: boolean } | { ok: false; message: string }> {
  if (params.isOnline && params.shift.sync_status === "SYNCED_COMMITTED") {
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
    if (!res.networkError) {
      return { ok: false, message: res.data.user_message ?? res.data.message ?? "Gagal menutup register." };
    }
  }

  const closedOffline: OfflineShiftRecord = {
    ...params.shift,
    status: "CLOSED",
    actual_closing_cash: params.actualCash,
    variance_resolution: params.varianceResolution,
    closed_at: params.effectiveNowIso,
    sync_status: "PENDING_SYNC",
  };
  await idbPut("offline_shifts", closedOffline);
  return { ok: true, closedShift: closedOffline, wasOffline: true };
}

export async function performSameShiftVoid(params: {
  creds: PosCredentials;
  order: OfflineOrderRecord;
  managerPin: string;
  reason: string;
  isOnline: boolean;
  verifiers: readonly StoredPinVerifierRecord[];
  shiftOrders: readonly OfflineOrderRecord[];
  leaseState: PosStoredLeaseState;
  effectiveNowIso: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  if (params.isOnline && params.order.sync_status === "SYNCED_COMMITTED") {
    const res = await voidSameShiftOrderOnline(params.creds, params.order.id, {
      manager_pin: params.managerPin,
      reason: params.reason,
      client_generated_uuid: generateUuidV7(),
    });
    if (!res.ok && !res.networkError) {
      return { ok: false, message: res.data.user_message ?? res.data.message ?? "Gagal melakukan void." };
    }
    await idbPut("offline_orders", { ...params.order, is_voided: true, void_reason: params.reason });
    return { ok: true };
  }

  const quota = canOfflineVoidOrder(params.shiftOrders, params.order.total_amount, params.leaseState);
  if (!quota.allowed) {
    return { ok: false, message: quota.reason };
  }

  const managers = params.verifiers.filter((v) => v.pin_role === "MANAGER" && !v.is_revoked);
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

  await idbPut("offline_orders", {
    ...params.order,
    is_voided: true,
    void_reason: params.reason,
    offline_voided_at: params.effectiveNowIso,
    offline_void_reason: params.reason,
    offline_void_authorizer_id: matched.user_id,
    sync_status: "PENDING_SYNC",
  });
  return { ok: true };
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
