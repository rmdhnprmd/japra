"use client";

import type { PosBootstrapDto, PosCatalogProductDto, PosOrderDto } from "@japra/api-contract";
import { roundRupiah } from "@japra/shared";
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { sha256Hex } from "./crypto";
import { printThermalReceipt } from "./escposPrint";
import {
  getSecurityState,
  setSecurityState,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import type { EvaluatedLeaseGuard } from "./leaseGuard";
import type { PosCredentials } from "./posApiClient";
import { applyCatalogStockDeltas } from "./posCatalogStockHelper";
import {
  buildEncryptedBackupFile,
  performCashMovement,
  performSameShiftVoid,
  performShiftClose,
  performShiftOpen,
  recordLocalOrderSale,
} from "./posCheckoutActions";
import { DEFAULT_LEASE_STATE, type PosBootstrapRefreshResult, type PosSessionContextValue } from "./posContextTypes";
import { LEASE_STATE_KEY, type BatchSyncOutcome } from "./posSyncWorker";
import type { usePosCartState } from "./usePosCartState";

const CREDS_KEY = "pos_credentials";

interface UsePosSessionActionsParams {
  bootstrap: PosBootstrapDto | null;
  credentials: PosCredentials;
  catalog: PosCatalogProductDto[];
  activeShift: OfflineShiftRecord | null;
  shiftOrders: OfflineOrderRecord[];
  verifiers: StoredPinVerifierRecord[];
  leaseState: PosStoredLeaseState;
  isOnline: boolean;
  guard: EvaluatedLeaseGuard;
  cart: ReturnType<typeof usePosCartState>;
  retryAttemptRef: MutableRefObject<number>;
  setCredentials: Dispatch<SetStateAction<PosCredentials>>;
  setCatalog: Dispatch<SetStateAction<PosCatalogProductDto[]>>;
  setActiveShift: Dispatch<SetStateAction<OfflineShiftRecord | null>>;
  setLeaseState: Dispatch<SetStateAction<PosStoredLeaseState>>;
  setIsOnline: Dispatch<SetStateAction<boolean>>;
  setActivePrintMode: Dispatch<SetStateAction<"receipt" | "shift_summary">>;
  setLastPrintedReceipt: Dispatch<SetStateAction<{ order: PosOrderDto; cashTendered?: number; changeAmount?: number } | null>>;
  refreshBootstrapWithCreds: (creds: PosCredentials) => Promise<PosBootstrapRefreshResult>;
  reloadLocalStores: (snap?: PosBootstrapDto | null, snapIsFresh?: boolean) => Promise<void>;
  triggerSyncNow: () => Promise<BatchSyncOutcome>;
  unlockSession: () => Promise<void>;
}

type SessionActionMethods = Pick<
  PosSessionContextValue,
  | "setCredentialsAndReload" | "completeLocalSale" | "openShift" | "recordCashMovement"
  | "closeShift" | "voidOrder" | "exportBackup" | "reprintOrder" | "printShiftSummary"
>;

export function usePosSessionActions(params: UsePosSessionActionsParams): SessionActionMethods {
  const {
    bootstrap, credentials, catalog, activeShift, shiftOrders, verifiers, leaseState, isOnline, guard, cart,
    retryAttemptRef, setCredentials, setCatalog, setActiveShift, setLeaseState, setIsOnline,
    setActivePrintMode, setLastPrintedReceipt, refreshBootstrapWithCreds, reloadLocalStores, triggerSyncNow, unlockSession,
  } = params;

  const adjustLocalCatalogStock = useCallback(async (deltas: ReadonlyArray<{ product_id: string; baseQtyDelta: number }>) => {
    const updated = await applyCatalogStockDeltas(deltas);
    if (updated) setCatalog(updated);
  }, [setCatalog]);

  return {
    setCredentialsAndReload: async (deviceId, deviceToken, eoek) => {
      const next = { deviceId, deviceToken };
      setCredentials(next);
      await setSecurityState(CREDS_KEY, next);
      if (eoek && eoek.trim().length === 16 && typeof window !== "undefined" && window.crypto?.subtle) {
        const digest = await sha256Hex(eoek.trim().toUpperCase());
        const prevLease = (await getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY)) ?? DEFAULT_LEASE_STATE;
        const updatedLease: PosStoredLeaseState = { ...prevLease, eoek_hash_sha256: digest };
        await setSecurityState(LEASE_STATE_KEY, updatedLease);
        setLeaseState(updatedLease);
      }
      const res = await refreshBootstrapWithCreds(next);
      if (res.ok) await unlockSession();
      return res;
    },
    completeLocalSale: async (paymentMethod, cashTendered, abortedQrisIntentId, saleOptions) => {
      if (!bootstrap || !activeShift || cart.cartLines.length === 0) {
        return { ok: false, message: "Shift aktif dan item keranjang diperlukan." };
      }
      const soldLines = cart.cartLines;
      const res = await recordLocalOrderSale({
        bootstrap, shift: activeShift, lines: soldLines,
        cartDiscountAmount: cart.cartDiscountAmount, paymentMethod,
        orderType: cart.orderType, orderLabel: cart.orderLabel,
        customerId: cart.selectedCustomer?.id ?? null, abortedQrisIntentId,
        isOnline, leaseState, guard, existingShiftOrders: shiftOrders,
        saleOptions,
      });
      if (!res.ok) return res;
      await adjustLocalCatalogStock(soldLines.map((l) => ({ product_id: l.product_id, baseQtyDelta: -(l.qty * l.conversion_to_base) })));
      cart.clearCart();
      const changeAmt = cashTendered !== undefined ? Math.max(0, roundRupiah(cashTendered - res.order.total_amount)) : undefined;
      setActivePrintMode("receipt");
      setLastPrintedReceipt({ order: res.order, cashTendered, changeAmount: changeAmt });
      await reloadLocalStores(bootstrap, false);
      if (isOnline) { retryAttemptRef.current = 0; void triggerSyncNow(); }
      return { ok: true, order: res.order };
    },
    openShift: async (openingFloat, isCoverShift, coverShiftReason) => {
      if (!bootstrap) return { ok: false, message: "Terminal belum terbootstrap." };
      const res = await performShiftOpen({ creds: credentials, bootstrap, openingFloat, isCoverShift, coverShiftReason, isOnline, effectiveNowIso: guard.effectiveTimestampIso });
      if (!res.ok) return res;
      if (res.offlineFallback) setIsOnline(false);
      setActiveShift(res.shift);
      await reloadLocalStores(bootstrap, false);
      return { ok: true };
    },
    recordCashMovement: async (eventType, amount, notes) => {
      if (!activeShift) return { ok: false, message: "Tidak ada shift aktif." };
      const res = await performCashMovement({ creds: credentials, shift: activeShift, eventType, amount, notes, actorId: bootstrap?.actor.id ?? null, isOnline, effectiveNowIso: guard.effectiveTimestampIso });
      if (!res.ok) return res;
      if (res.offlineFallback) setIsOnline(false);
      setActiveShift(res.shift);
      await reloadLocalStores(bootstrap, false);
      if (isOnline && !res.offlineFallback && res.needsSync) { retryAttemptRef.current = 0; void triggerSyncNow(); }
      return { ok: true };
    },
    closeShift: async (actualCash, varianceResolution, notes) => {
      if (!activeShift) return { ok: false, message: "Tidak ada shift aktif." };
      const res = await performShiftClose({ creds: credentials, shift: activeShift, shiftOrders, actualCash, varianceResolution, notes, isOnline, effectiveNowIso: guard.effectiveTimestampIso });
      if (!res.ok) return res;
      if (res.offlineFallback) setIsOnline(false);
      if (res.wasOffline) {
        const next = { ...leaseState, offline_closed_shifts_count: leaseState.offline_closed_shifts_count + 1 };
        setLeaseState(next);
        await setSecurityState(LEASE_STATE_KEY, next);
      }
      setActiveShift(null);
      await reloadLocalStores(bootstrap, false);
      if (isOnline && !res.offlineFallback && res.wasOffline) { retryAttemptRef.current = 0; void triggerSyncNow(); }
      return { ok: true };
    },
    voidOrder: async (order, managerPin, reason) => {
      const res = await performSameShiftVoid({ creds: credentials, order, managerPin, reason, actorUserId: bootstrap?.actor.id ?? null, isOnline, verifiers, shiftOrders, leaseState, effectiveNowIso: guard.effectiveTimestampIso });
      if (!res.ok) return res;
      if (res.offlineFallback) setIsOnline(false);
      await adjustLocalCatalogStock(order.lines.map((l) => {
        const catItem = catalog.find((p) => p.id === l.product_id);
        const uomConv = catItem?.uoms.find((u) => u.uom_name === l.uom_name)?.conversion_to_base ?? 1;
        return { product_id: l.product_id, baseQtyDelta: l.qty * uomConv };
      }));
      await reloadLocalStores(bootstrap, false);
      if (isOnline && !res.offlineFallback && res.needsSync) { retryAttemptRef.current = 0; void triggerSyncNow(); }
      return { ok: true };
    },
    exportBackup: async (eoek) => {
      if (!bootstrap) return { ok: false, message: "Data perangkat tidak tersedia." };
      const res = await buildEncryptedBackupFile({ bootstrap, eoek, leaseState });
      if (!res.ok) return res;
      const blob = new Blob([res.content], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename;
      link.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    },
    reprintOrder: async (order, cashTendered, changeAmount) => {
      setActivePrintMode("receipt");
      setLastPrintedReceipt({ order, cashTendered, changeAmount });
      if (bootstrap) {
        window.setTimeout(() => {
          void printThermalReceipt(
            {
              storeName: bootstrap.branch.brand_name || bootstrap.tenant.display_name || "JapraPOS",
              branchName: bootstrap.branch.name,
              branchAddress: bootstrap.branch.address ?? null,
              branchPhone: bootstrap.branch.phone_number ?? null,
              order,
              cashTendered,
              changeAmount,
            },
            true,
          );
        }, 60);
      }
    },
    printShiftSummary: () => {
      setActivePrintMode("shift_summary");
      window.setTimeout(() => window.print(), 60);
    },
  };
}
