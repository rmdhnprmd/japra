import type { OfflineOrderRecord, PosStoredLeaseState, StoredPinVerifierRecord } from "./indexedDb";
import { sha256Hex, verifyPinPbkdf2Offline } from "./crypto";

export const BACKWARD_CLOCK_JUMP_LIMIT_MS = 300_000; // 5 minutes
export const SERVER_DRIFT_LIMIT_MS = 900_000; // 15 minutes
export const HARD_OFFLINE_LOCK_HOURS = 168; // 7 days
export const OFFLINE_VOID_MAX_ITEMS = 3;
export const OFFLINE_VOID_MAX_AMOUNT = 200_000;
export const OFFLINE_DISCOUNT_MAX_PCT = 10;
export const OFFLINE_DISCOUNT_MAX_AMOUNT = 300_000;

export interface EvaluatedLeaseGuard {
  hoursSinceLastSync: number;
  maxHours: number;
  shiftsUsed: number;
  maxShifts: number;
  quotaNearExpiry: boolean;
  leaseExpired: boolean;
  hardExportOnlyLock: boolean;
  effectiveTimestampIso: string;
}

export function evaluateOfflineGuard(
  state: PosStoredLeaseState,
  isOnline: boolean,
  branchLimitHours = 72,
): EvaluatedLeaseGuard {
  const maxHours = state.lease?.max_hours ?? branchLimitHours;
  const maxShifts = state.lease?.max_shifts ?? 8;
  const nowEffectiveMs =
    typeof window === "undefined" ? 0 : Date.now() + (state.manual_clock_offset_ms || 0);
  const lastSyncMs = state.last_online_sync_at ? Date.parse(state.last_online_sync_at) : NaN;
  const hoursSinceLastSync =
    typeof window === "undefined" || Number.isNaN(lastSyncMs)
      ? 0
      : Math.max(0, (nowEffectiveMs - lastSyncMs) / 3_600_000);
  const shiftsUsed = state.offline_closed_shifts_count || 0;

  const hardExportOnlyLock = !isOnline && hoursSinceLastSync >= HARD_OFFLINE_LOCK_HOURS;
  const leaseExpired =
    !isOnline && (hoursSinceLastSync >= maxHours || shiftsUsed >= maxShifts);
  const quotaNearExpiry =
    !isOnline &&
    !leaseExpired &&
    (hoursSinceLastSync >= maxHours * 0.8 || shiftsUsed >= maxShifts - 1);

  return {
    hoursSinceLastSync,
    maxHours,
    shiftsUsed,
    maxShifts,
    quotaNearExpiry,
    leaseExpired,
    hardExportOnlyLock,
    effectiveTimestampIso: nowEffectiveMs > 0 ? new Date(nowEffectiveMs).toISOString() : "",
  };
}

export function detectBackwardClockTamper(state: PosStoredLeaseState): boolean {
  const nowMs = Date.now();
  if (state.clock_tampered) return true;
  if (state.last_seen_monotonic_ms > 0 && nowMs < state.last_seen_monotonic_ms - BACKWARD_CLOCK_JUMP_LIMIT_MS) {
    return true;
  }
  return false;
}

export async function calibrateOfflineClock(params: {
  managerPin: string;
  eoek: string;
  targetStoreIsoTime: string;
  verifiers: readonly StoredPinVerifierRecord[];
  state: PosStoredLeaseState;
}): Promise<{ ok: true; nextState: PosStoredLeaseState } | { ok: false; message: string }> {
  const targetMs = Date.parse(params.targetStoreIsoTime);
  if (Number.isNaN(targetMs)) {
    return { ok: false, message: "Format tanggal dan waktu toko tidak valid." };
  }

  const normalizedEoek = params.eoek.trim().toUpperCase();
  if (normalizedEoek.length !== 16) {
    return { ok: false, message: "EOEK harus tepat 16 karakter alfanumerik." };
  }

  if (params.state.eoek_hash_sha256) {
    const eoekDigest = await sha256Hex(normalizedEoek);
    if (eoekDigest !== params.state.eoek_hash_sha256) {
      return { ok: false, message: "EOEK 16-karakter tidak cocok dengan perangkat ini." };
    }
  }

  const activeManagers = params.verifiers.filter((v) => v.pin_role === "MANAGER" && !v.is_revoked);
  let matchedManager = false;
  for (const mgr of activeManagers) {
    if (await verifyPinPbkdf2Offline(params.managerPin, mgr)) {
      matchedManager = true;
      break;
    }
  }

  if (!matchedManager) {
    return { ok: false, message: "PIN Manajer 6-digit tidak cocok atau telah dicabut." };
  }

  return {
    ok: true,
    nextState: {
      ...params.state,
      last_seen_monotonic_ms: Date.now(),
      manual_clock_offset_ms: targetMs - Date.now(),
      clock_tampered: false,
      manual_clock_calibrated: true,
    },
  };
}

export interface OfflineVoidQuotaStatus {
  usedCount: number;
  maxItems: number;
  remainingItems: number;
  usedAmount: number;
  maxAmount: number;
  remainingAmount: number;
}

export function getOfflineVoidQuotaStatus(
  shiftOrders: readonly OfflineOrderRecord[],
  leaseState: PosStoredLeaseState,
): OfflineVoidQuotaStatus {
  const maxItems =
    leaseState.lease?.void_max_items_per_shift ??
    leaseState.lease?.max_offline_void_items ??
    OFFLINE_VOID_MAX_ITEMS;
  const maxAmount =
    leaseState.lease?.void_max_amount_per_shift ??
    leaseState.lease?.max_offline_void_amount ??
    OFFLINE_VOID_MAX_AMOUNT;

  const voided = shiftOrders.filter((o) => Boolean(o.offline_voided_at));
  const usedCount = voided.length;
  const usedAmount = voided.reduce((sum, o) => sum + o.total_amount, 0);

  return {
    usedCount,
    maxItems,
    remainingItems: Math.max(0, maxItems - usedCount),
    usedAmount,
    maxAmount,
    remainingAmount: Math.max(0, maxAmount - usedAmount),
  };
}

export function canOfflineVoidOrder(
  shiftOrders: readonly OfflineOrderRecord[],
  targetAmount: number,
  leaseState: PosStoredLeaseState,
): { allowed: true } | { allowed: false; reason: string } {
  const quota = getOfflineVoidQuotaStatus(shiftOrders, leaseState);

  if (quota.usedCount + 1 > quota.maxItems || quota.usedAmount + targetAmount > quota.maxAmount) {
    return {
      allowed: false,
      reason: `Batas Void Offline terlampaui (maks ${quota.maxItems} struk / Rp ${quota.maxAmount.toLocaleString("id-ID")} per shift).`,
    };
  }
  return { allowed: true };
}

export function checkOfflineDiscountAllowed(
  grossSubtotal: number,
  proposedDiscount: number,
  alreadyGivenInShift: number,
  isOnline: boolean,
  leaseState: PosStoredLeaseState,
): { allowed: true } | { allowed: false; reason: string } {
  if (isOnline || proposedDiscount <= 0) return { allowed: true };
  const maxPct =
    leaseState.lease?.discount_max_pct ??
    leaseState.lease?.max_offline_discount_pct ??
    OFFLINE_DISCOUNT_MAX_PCT;
  const maxShiftAmt =
    leaseState.lease?.discount_max_amount_per_shift ??
    leaseState.lease?.max_offline_discount_amount ??
    OFFLINE_DISCOUNT_MAX_AMOUNT;

  const pct = grossSubtotal > 0 ? (proposedDiscount / grossSubtotal) * 100 : 0;
  if (pct > maxPct) {
    return { allowed: false, reason: `Diskon offline dibatasi maksimal ${maxPct}% per transaksi.` };
  }
  if (alreadyGivenInShift + proposedDiscount > maxShiftAmt) {
    return {
      allowed: false,
      reason: `Akumulasi diskon offline melebihi batas Rp ${maxShiftAmt.toLocaleString("id-ID")} per shift.`,
    };
  }
  return { allowed: true };
}
