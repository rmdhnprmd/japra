"use client";

import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosCrmCustomerDto,
  PosOrderDto,
} from "@japra/api-contract";
import { calculatePosCartTotals, generateUuidV7, roundRupiah } from "@japra/shared";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { verifyPinPbkdf2Offline } from "./crypto";
import {
  getSecurityState,
  idbDelete,
  idbGetAll,
  idbPut,
  idbReplaceAll,
  saveCatalogSnapshot,
  setSecurityState,
  type HeldBillRecord,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import { calibrateOfflineClock, detectBackwardClockTamper, evaluateOfflineGuard, type EvaluatedLeaseGuard } from "./leaseGuard";
import {
  exchangePosHandoff,
  fetchPosBootstrap,
  sendPosHeartbeat,
  type PosCredentials,
} from "./posApiClient";
import {
  buildEncryptedBackupFile,
  performCashMovement,
  performSameShiftVoid,
  performShiftClose,
  performShiftOpen,
  recordLocalOrderSale,
  type CartLine,
} from "./posCheckoutActions";
import { computeRetryDelayMs, executeSingleBatchSync, LEASE_STATE_KEY, reconcileOrdersFromServerIds } from "./posSyncWorker";
import { printThermalReceipt } from "./escposPrint";

const CREDS_KEY = "pos_credentials";
const BOOTSTRAP_KEY = "pos_bootstrap_snapshot";
const IDLE_MS = 15 * 60 * 1000;

const DEFAULT_LEASE_STATE: PosStoredLeaseState = {
  lease: null,
  last_online_sync_at: "",
  offline_closed_shifts_count: 0,
  last_seen_monotonic_ms: 0,
  manual_clock_offset_ms: 0,
  clock_tampered: false,
  manual_clock_calibrated: false,
};

export interface PosSessionContextValue {
  ready: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  syncState: "online_synced" | "syncing" | "offline";
  bootstrap: PosBootstrapDto | null;
  credentials: PosCredentials;
  catalog: PosCatalogProductDto[];
  activeShift: OfflineShiftRecord | null;
  shiftOrders: OfflineOrderRecord[];
  pendingOrders: OfflineOrderRecord[];
  heldBills: HeldBillRecord[];
  cartLines: CartLine[];
  cartDiscountAmount: number;
  selectedCustomer: PosCrmCustomerDto | null;
  cartTotals: ReturnType<typeof calculatePosCartTotals>;
  leaseState: PosStoredLeaseState;
  guard: EvaluatedLeaseGuard;
  isIdleLocked: boolean;
  duplicateTabBlocked: boolean;
  hardSuspendedNotice: boolean;
  decommissionedNotice: boolean;
  actorHasPinVerifier: boolean;
  lastPrintedReceipt: { order: PosOrderDto; cashTendered?: number; changeAmount?: number } | null;
  syncBannerError: string | null;
  setCredentialsAndReload: (deviceId: string, deviceToken: string | null) => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  addProductToCart: (product: PosCatalogProductDto, uomName?: string) => void;
  updateLineQty: (productId: string, uomName: string, deltaOrExact: number, exact?: boolean) => void;
  changeLineUom: (productId: string, oldUom: string, newUom: string) => void;
  setCartDiscountAmount: (amt: number) => void;
  setSelectedCustomer: (c: PosCrmCustomerDto | null) => void;
  clearCart: () => void;
  holdCurrentBill: (label?: string) => Promise<void>;
  resumeHeldBill: (billId: string) => Promise<void>;
  discardHeldBill: (billId: string) => Promise<void>;
  completeLocalSale: (paymentMethod: PosOrderDto["payment_method"], cashTendered?: number, abortedQrisIntentId?: string | null) => Promise<{ ok: boolean; order?: OfflineOrderRecord; message?: string }>;
  openShift: (openingFloat: number, isCoverShift: boolean, coverShiftReason: string) => Promise<{ ok: boolean; message?: string }>;
  recordCashMovement: (eventType: "CASH_IN" | "CASH_OUT", amount: number, notes: string) => Promise<{ ok: boolean; message?: string }>;
  closeShift: (actualCash: number, varianceResolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE", notes: string) => Promise<{ ok: boolean; message?: string }>;
  voidOrder: (order: OfflineOrderRecord, managerPin: string, reason: string) => Promise<{ ok: boolean; message?: string }>;
  triggerSyncNow: () => Promise<void>;
  exportBackup: (eoek: string) => Promise<{ ok: boolean; message?: string }>;
  lockTerminal: () => void;
  unlockTerminal: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  calibrateClock: (params: { managerPin: string; eoek: string; targetStoreIsoTime: string }) => Promise<{ ok: boolean; message?: string }>;
  switchCashier: () => Promise<void>;
  reprintOrder: (order: PosOrderDto, cashTendered?: number, changeAmount?: number) => Promise<void>;
}

const PosSessionContext = createContext<PosSessionContextValue | null>(null);

export function PosSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [credentials, setCredentials] = useState<PosCredentials>({ deviceId: null, deviceToken: null });
  const [bootstrap, setBootstrap] = useState<PosBootstrapDto | null>(null);
  const [catalog, setCatalog] = useState<PosCatalogProductDto[]>([]);
  const [activeShift, setActiveShift] = useState<OfflineShiftRecord | null>(null);
  const [shiftOrders, setShiftOrders] = useState<OfflineOrderRecord[]>([]);
  const [pendingOrders, setPendingOrders] = useState<OfflineOrderRecord[]>([]);
  const [heldBills, setHeldBills] = useState<HeldBillRecord[]>([]);
  const [verifiers, setVerifiers] = useState<StoredPinVerifierRecord[]>([]);
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cartDiscountAmount, setCartDiscountAmount] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState<PosCrmCustomerDto | null>(null);
  const [leaseState, setLeaseState] = useState<PosStoredLeaseState>(DEFAULT_LEASE_STATE);
  const [isIdleLocked, setIsIdleLocked] = useState(false);
  const [duplicateTabBlocked, setDuplicateTabBlocked] = useState(false);
  const [hardSuspendedNotice, setHardSuspendedNotice] = useState(false);
  const [decommissionedNotice, setDecommissionedNotice] = useState(false);
  const [lastPrintedReceipt, setLastPrintedReceipt] = useState<{ order: PosOrderDto; cashTendered?: number; changeAmount?: number } | null>(null);
  const [syncBannerError, setSyncBannerError] = useState<string | null>(null);
  const retryAttemptRef = useRef(0);

  const reloadLocalStores = useCallback(async (snap?: PosBootstrapDto | null) => {
    const [cat, shifts, orders, bills, pins, storedLease] = await Promise.all([
      idbGetAll<PosCatalogProductDto>("catalog_items"),
      idbGetAll<OfflineShiftRecord>("offline_shifts"),
      idbGetAll<OfflineOrderRecord>("offline_orders"),
      idbGetAll<HeldBillRecord>("held_bills"),
      idbGetAll<StoredPinVerifierRecord>("pin_verifiers"),
      getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY),
    ]);
    setCatalog(cat);
    setHeldBills(bills);
    setVerifiers(pins);
    if (storedLease) setLeaseState(storedLease);

    const openLocal = shifts.find((s) => s.status === "OPEN") ?? null;
    const remoteActive = snap?.active_shift ?? null;
    const resolvedShift: OfflineShiftRecord | null = openLocal
      ? openLocal
      : remoteActive
        ? { ...remoteActive, client_generated_uuid: remoteActive.client_generated_uuid ?? remoteActive.id, cash_movements: [], sync_status: "SYNCED_COMMITTED" }
        : null;
    setActiveShift(resolvedShift);

    const pending = orders.filter((o) => o.sync_status === "PENDING_SYNC");
    setPendingOrders(pending);

    const serverOrders: OfflineOrderRecord[] = (snap?.shift_orders ?? []).map((o) => ({
      ...o,
      pos_shift_id: o.pos_shift_id ?? resolvedShift?.id ?? "",
      sync_status: "SYNCED_COMMITTED",
      sync_attempts: 0,
    }));
    const mergedMap = new Map<string, OfflineOrderRecord>();
    for (const o of serverOrders) mergedMap.set(o.client_generated_uuid, o);
    for (const o of orders) mergedMap.set(o.client_generated_uuid, o);
    setShiftOrders(Array.from(mergedMap.values()).sort((a, b) => (b.transaction_timestamp ?? "").localeCompare(a.transaction_timestamp ?? "")));
  }, []);

  const refreshBootstrapWithCreds = useCallback(
    async (creds: PosCredentials) => {
      if (!creds.deviceId || !navigator.onLine) return;
      const res = await fetchPosBootstrap(creds, creds.deviceId);
      if (!res.ok || !res.data.data) return;

      const dto = res.data.data;
      setBootstrap(dto);
      setDecommissionedNotice(dto.device.status === "DECOMMISSIONED");
      setHardSuspendedNotice(dto.tenant.status === "HARD_SUSPENDED");
      await setSecurityState(BOOTSTRAP_KEY, dto);
      await saveCatalogSnapshot(dto.catalog);

      const revokedSet = new Set(dto.revoked_manager_ids);
      // Cashier verifiers are inserted first so dual Cashier/Manager users preserve pin_role="MANAGER" under user_id keyPath
      const pinRecords: StoredPinVerifierRecord[] = [
        ...dto.cashier_pin_verifiers.map((v) => ({ ...v, pin_role: "CASHIER" as const, is_revoked: revokedSet.has(v.user_id) })),
        ...dto.manager_pin_verifiers.map((v) => ({ ...v, pin_role: "MANAGER" as const, is_revoked: revokedSet.has(v.user_id) })),
      ];
      await idbReplaceAll("pin_verifiers", pinRecords);

      const prevLease = (await getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY)) ?? DEFAULT_LEASE_STATE;
      const nextLease: PosStoredLeaseState = {
        ...prevLease,
        lease: dto.offline_quota_lease,
        last_online_sync_at: dto.server_time_utc,
        last_seen_monotonic_ms: Date.now(),
        manual_clock_offset_ms: 0,
        manual_clock_calibrated: false,
      };
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      setLeaseState(nextLease);
      await reloadLocalStores(dto);
    },
    [reloadLocalStores],
  );

  // Initial mount: Service Worker + Single-Tab Lock + Handoff exchange + IndexedDB hydration
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("japra-pos-tab") : null;
    if (bc) {
      bc.postMessage("POS_TAB_HELLO");
      bc.onmessage = (ev) => {
        if (ev.data === "POS_TAB_HELLO") bc.postMessage("POS_TAB_ACTIVE");
        if (ev.data === "POS_TAB_ACTIVE") setDuplicateTabBlocked(true);
      };
    }
    if (navigator.locks) {
      void navigator.locks.request("japra-pos-single-tab", { ifAvailable: true }, async (lock) => {
        if (!lock) {
          setDuplicateTabBlocked(true);
          return;
        }
        await new Promise(() => undefined);
      });
    }

    const init = async () => {
      setIsOnline(navigator.onLine);
      const urlParams = new URLSearchParams(window.location.search);
      const handoff = urlParams.get("handoff_code");
      let activeCreds = (await getSecurityState<PosCredentials>(CREDS_KEY)) ?? { deviceId: null, deviceToken: null };

      if (handoff) {
        window.history.replaceState(null, "", window.location.pathname);
        const ex = await exchangePosHandoff({ handoff_code: handoff, device_id: activeCreds.deviceId, sandbox_preview: true });
        if (ex.ok && ex.data.device_id) {
          activeCreds = {
            deviceId: ex.data.device_id,
            deviceToken: ex.data.device_bearer_token ?? ex.data.device_token ?? null,
          };
          await setSecurityState(CREDS_KEY, activeCreds);
        }
      }

      setCredentials(activeCreds);
      const cachedBoot = await getSecurityState<PosBootstrapDto>(BOOTSTRAP_KEY);
      if (cachedBoot) setBootstrap(cachedBoot);
      await reloadLocalStores(cachedBoot);
      if (navigator.onLine && activeCreds.deviceId) {
        await refreshBootstrapWithCreds(activeCreds);
      }
      setReady(true);
    };

    void init();
    return () => bc?.close();
  }, [refreshBootstrapWithCreds, reloadLocalStores]);

  // Network & idle lock listeners
  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);

    let lastActivity = Date.now();
    const bump = () => {
      lastActivity = Date.now();
    };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);

    const idleTimer = window.setInterval(() => {
      if (bootstrap && !isIdleLocked && Date.now() - lastActivity >= IDLE_MS) {
        setIsIdleLocked(true);
      }
      setLeaseState((prev) => {
        const tampered = detectBackwardClockTamper(prev);
        if (tampered === prev.clock_tampered) return { ...prev, last_seen_monotonic_ms: Date.now() };
        const next = { ...prev, clock_tampered: tampered };
        void setSecurityState(LEASE_STATE_KEY, next);
        return next;
      });
    }, 30_000);

    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
      window.clearInterval(idleTimer);
    };
  }, [bootstrap, isIdleLocked]);

  const triggerSyncNow = useCallback(async () => {
    if (!isOnline || !credentials.deviceId || isSyncing) return;
    setIsSyncing(true);
    setSyncBannerError(null);
    const outcome = await executeSingleBatchSync(credentials, leaseState);
    setIsSyncing(false);

    if (outcome.decommissioned) setDecommissionedNotice(true);
    if (outcome.hardSuspended) setHardSuspendedNotice(true);
    if (outcome.clockTampered) {
      setLeaseState((prev) => ({ ...prev, clock_tampered: true }));
    }
    if (outcome.failedReason) {
      retryAttemptRef.current += 1;
      setSyncBannerError(outcome.failedReason);
    } else if (outcome.syncedCount > 0) {
      retryAttemptRef.current = 0;
      const next = { ...leaseState, last_online_sync_at: new Date().toISOString(), offline_closed_shifts_count: 0 };
      setLeaseState(next);
      await setSecurityState(LEASE_STATE_KEY, next);
      await refreshBootstrapWithCreds(credentials);
    } else {
      await reloadLocalStores(bootstrap);
    }
  }, [bootstrap, credentials, isOnline, isSyncing, leaseState, refreshBootstrapWithCreds, reloadLocalStores]);

  // 5-minute Heartbeat + exponential retry backoff sync loop
  useEffect(() => {
    if (!isOnline || !credentials.deviceId) return;
    const runHeartbeat = async () => {
      const pending = await idbGetAll<OfflineOrderRecord>("offline_orders");
      const uuids = pending.map((o) => o.client_generated_uuid);
      const hb = await sendPosHeartbeat(credentials, {
        client_time_utc: new Date(Date.now() + (leaseState.manual_clock_offset_ms || 0)).toISOString(),
        manual_clock_calibrated: leaseState.manual_clock_calibrated,
        pending_queue_count: pending.length,
        oldest_unsynced_tx_at: pending[0]?.transaction_timestamp ?? null,
        pending_client_uuids: uuids,
      });
      if (hb.ok && hb.data.data) {
        await reconcileOrdersFromServerIds(
          hb.data.data.committed_client_uuids,
          hb.data.data.resolved_client_uuids,
          hb.data.data.quarantined_acknowledged_uuids,
        );
        await reloadLocalStores(bootstrap);
      }
    };

    const hbTimer = window.setInterval(() => void runHeartbeat(), 300_000);
    const delayMs = pendingOrders.length > 0 ? computeRetryDelayMs(retryAttemptRef.current) : 60_000;
    const syncTimer = window.setTimeout(() => {
      if (pendingOrders.length > 0) void triggerSyncNow();
    }, delayMs);

    return () => {
      window.clearInterval(hbTimer);
      window.clearTimeout(syncTimer);
    };
  }, [bootstrap, credentials, isOnline, leaseState.manual_clock_calibrated, leaseState.manual_clock_offset_ms, pendingOrders.length, reloadLocalStores, triggerSyncNow]);

  const guard = useMemo(
    () => evaluateOfflineGuard(leaseState, isOnline, bootstrap?.branch.offline_sales_limit_hours ?? 72),
    [bootstrap?.branch.offline_sales_limit_hours, isOnline, leaseState],
  );

  const cartTotals = useMemo(
    () =>
      calculatePosCartTotals(
        cartLines.map((l) => ({ qty: l.qty, unitPrice: l.unit_price, taxRate: l.tax_rate, discountAmount: l.discount_amount })),
        {
          cartDiscountAmount,
          serviceChargeRate: bootstrap?.branch.service_charge_rate ?? 0,
          isTaxInclusive: bootstrap?.branch.is_tax_inclusive ?? false,
          branchTaxRate: bootstrap?.branch.tax_rate ?? 0,
        },
      ),
    [bootstrap?.branch.is_tax_inclusive, bootstrap?.branch.service_charge_rate, bootstrap?.branch.tax_rate, cartDiscountAmount, cartLines],
  );

  const value: PosSessionContextValue = {
    ready,
    isOnline,
    isSyncing,
    syncState: !isOnline ? "offline" : isSyncing || pendingOrders.length > 0 ? "syncing" : "online_synced",
    bootstrap,
    credentials,
    catalog,
    activeShift,
    shiftOrders,
    pendingOrders,
    heldBills,
    cartLines,
    cartDiscountAmount,
    selectedCustomer,
    cartTotals,
    leaseState,
    guard,
    isIdleLocked,
    duplicateTabBlocked,
    hardSuspendedNotice,
    decommissionedNotice,
    actorHasPinVerifier: Boolean(bootstrap && verifiers.some((v) => v.user_id === bootstrap.actor.id)),
    lastPrintedReceipt,
    syncBannerError,
    setCredentialsAndReload: async (deviceId, deviceToken) => {
      const next = { deviceId, deviceToken };
      setCredentials(next);
      await setSecurityState(CREDS_KEY, next);
      await refreshBootstrapWithCreds(next);
    },
    refreshBootstrap: () => refreshBootstrapWithCreds(credentials),
    addProductToCart: (product, uomName) => {
      const targetUom = uomName ? product.uoms.find((u) => u.uom_name === uomName) : undefined;
      const resolvedUom = targetUom?.uom_name ?? product.base_uom;
      const unitPrice = targetUom?.sell_price ?? product.sell_price;
      const conversion = targetUom?.conversion_to_base ?? 1;

      setCartLines((prev) => {
        const idx = prev.findIndex((l) => l.product_id === product.id && l.uom_name === resolvedUom);
        if (idx >= 0) {
          return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
        }
        return [
          ...prev,
          {
            product_id: product.id,
            sku: product.sku,
            product_name: product.name,
            uom_name: resolvedUom,
            conversion_to_base: conversion,
            qty: 1,
            unit_price: unitPrice,
            tax_rate: product.tax_rate,
            discount_amount: 0,
            uoms: product.uoms,
            base_uom: product.base_uom,
            base_sell_price: product.sell_price,
          },
        ];
      });
    },
    updateLineQty: (productId, uomName, deltaOrExact, exact = false) => {
      setCartLines((prev) =>
        prev
          .map((l) => {
            if (l.product_id !== productId || l.uom_name !== uomName) return l;
            const nextQty = exact ? deltaOrExact : l.qty + deltaOrExact;
            return nextQty > 0 ? { ...l, qty: nextQty } : null;
          })
          .filter((x): x is CartLine => x !== null),
      );
    },
    changeLineUom: (productId, oldUom, newUom) => {
      setCartLines((prev) =>
        prev.map((l) => {
          if (l.product_id !== productId || l.uom_name !== oldUom) return l;
          const match = l.uoms.find((u) => u.uom_name === newUom);
          return {
            ...l,
            uom_name: match?.uom_name ?? l.base_uom,
            conversion_to_base: match?.conversion_to_base ?? 1,
            unit_price: match?.sell_price ?? l.base_sell_price,
          };
        }),
      );
    },
    setCartDiscountAmount: (amt) => setCartDiscountAmount(Math.max(0, roundRupiah(amt))),
    setSelectedCustomer,
    clearCart: () => {
      setCartLines([]);
      setCartDiscountAmount(0);
      setSelectedCustomer(null);
    },
    holdCurrentBill: async (label) => {
      if (cartLines.length === 0) return;
      const nowIso = new Date().toISOString();
      const bill: HeldBillRecord = {
        id: generateUuidV7(),
        label: label?.trim() || `Nota #${heldBills.length + 1}`,
        created_at: nowIso,
        updated_at: nowIso,
        customer_id: selectedCustomer?.id ?? null,
        customer_name: selectedCustomer?.name ?? null,
        cart_discount_amount: cartDiscountAmount,
        lines: cartLines.map((l) => ({
          product_id: l.product_id,
          sku: l.sku,
          product_name: l.product_name,
          uom_name: l.uom_name,
          conversion_to_base: l.conversion_to_base,
          qty: l.qty,
          unit_price: l.unit_price,
          tax_rate: l.tax_rate,
          discount_amount: l.discount_amount,
        })),
      };
      await idbPut("held_bills", bill);
      setCartLines([]);
      setCartDiscountAmount(0);
      setSelectedCustomer(null);
      await reloadLocalStores(bootstrap);
    },
    resumeHeldBill: async (billId) => {
      const target = heldBills.find((b) => b.id === billId);
      if (!target) return;
      setCartLines(
        target.lines.map((l) => {
          const catItem = catalog.find((p) => p.id === l.product_id);
          return {
            ...l,
            uoms: catItem?.uoms ?? [],
            base_uom: catItem?.base_uom ?? l.uom_name,
            base_sell_price: catItem?.sell_price ?? l.unit_price,
          };
        }),
      );
      setCartDiscountAmount(target.cart_discount_amount);
      setSelectedCustomer(
        target.customer_id && target.customer_name
          ? {
              id: target.customer_id,
              code: "",
              name: target.customer_name,
              phone_number: null,
              loyalty_points: 0,
              lifetime_pos_spend: 0,
            }
          : null,
      );
      await idbDelete("held_bills", billId);
      await reloadLocalStores(bootstrap);
    },
    discardHeldBill: async (billId) => {
      await idbDelete("held_bills", billId);
      await reloadLocalStores(bootstrap);
    },
    completeLocalSale: async (paymentMethod, cashTendered, abortedQrisIntentId) => {
      if (!bootstrap || !activeShift || cartLines.length === 0) {
        return { ok: false, message: "Shift aktif dan item keranjang diperlukan." };
      }
      const res = await recordLocalOrderSale({
        bootstrap,
        shift: activeShift,
        lines: cartLines,
        cartDiscountAmount,
        paymentMethod,
        customerId: selectedCustomer?.id ?? null,
        abortedQrisIntentId,
        isOnline,
        leaseState,
        guard,
        existingShiftOrders: shiftOrders,
      });
      if (!res.ok) return res;

      setCartLines([]);
      setCartDiscountAmount(0);
      setSelectedCustomer(null);
      const changeAmt = cashTendered !== undefined ? Math.max(0, roundRupiah(cashTendered - res.order.total_amount)) : undefined;
      setLastPrintedReceipt({ order: res.order, cashTendered, changeAmount: changeAmt });
      await reloadLocalStores(bootstrap);
      if (isOnline) {
        void triggerSyncNow();
      }
      return { ok: true, order: res.order };
    },
    openShift: async (openingFloat, isCoverShift, coverShiftReason) => {
      if (!bootstrap) return { ok: false, message: "Terminal belum terbootstrap." };
      const res = await performShiftOpen({
        creds: credentials,
        bootstrap,
        openingFloat,
        isCoverShift,
        coverShiftReason,
        isOnline,
        effectiveNowIso: guard.effectiveTimestampIso,
      });
      if (!res.ok) return res;
      setActiveShift(res.shift);
      await reloadLocalStores(bootstrap);
      return { ok: true };
    },
    recordCashMovement: async (eventType, amount, notes) => {
      if (!activeShift) return { ok: false, message: "Tidak ada shift aktif." };
      const res = await performCashMovement({
        creds: credentials,
        shift: activeShift,
        eventType,
        amount,
        notes,
        isOnline,
        effectiveNowIso: guard.effectiveTimestampIso,
      });
      if (!res.ok) return res;
      setActiveShift(res.shift);
      return { ok: true };
    },
    closeShift: async (actualCash, varianceResolution, notes) => {
      if (!activeShift) return { ok: false, message: "Tidak ada shift aktif." };
      const res = await performShiftClose({
        creds: credentials,
        shift: activeShift,
        actualCash,
        varianceResolution,
        notes,
        isOnline,
        effectiveNowIso: guard.effectiveTimestampIso,
      });
      if (!res.ok) return res;
      if (res.wasOffline) {
        const next = { ...leaseState, offline_closed_shifts_count: leaseState.offline_closed_shifts_count + 1 };
        setLeaseState(next);
        await setSecurityState(LEASE_STATE_KEY, next);
      }
      setActiveShift(null);
      await reloadLocalStores(bootstrap);
      if (isOnline && res.wasOffline) void triggerSyncNow();
      return { ok: true };
    },
    voidOrder: async (order, managerPin, reason) => {
      const res = await performSameShiftVoid({
        creds: credentials,
        order,
        managerPin,
        reason,
        isOnline,
        verifiers,
        shiftOrders,
        leaseState,
        effectiveNowIso: guard.effectiveTimestampIso,
      });
      if (!res.ok) return res;
      await reloadLocalStores(bootstrap);
      return { ok: true };
    },
    triggerSyncNow,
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
    lockTerminal: () => setIsIdleLocked(true),
    unlockTerminal: async (pin) => {
      if (!bootstrap) return { ok: false, error: "Sesi belum dimuat." };
      const v = verifiers.find((item) => item.user_id === bootstrap.actor.id);
      if (!v) return { ok: false, error: "Verifier PBKDF2 tidak ditemukan. Gunakan Ganti Kasir." };
      const valid = await verifyPinPbkdf2Offline(pin, v);
      if (!valid) return { ok: false, error: "PIN 6-digit salah." };
      setIsIdleLocked(false);
      return { ok: true };
    },
    calibrateClock: async (params) => {
      const res = await calibrateOfflineClock({ ...params, verifiers, state: leaseState });
      if (!res.ok) return res;
      setLeaseState(res.nextState);
      await setSecurityState(LEASE_STATE_KEY, res.nextState);
      return { ok: true };
    },
    switchCashier: async () => {
      setIsIdleLocked(false);
      router.push("/login");
    },
    reprintOrder: async (order, cashTendered, changeAmount) => {
      setLastPrintedReceipt({ order, cashTendered, changeAmount });
      if (bootstrap) {
        window.setTimeout(() => {
          void printThermalReceipt(
            {
              storeName: bootstrap.tenant.display_name,
              branchName: bootstrap.branch.name,
              order,
              cashTendered,
              changeAmount,
            },
            true,
          );
        }, 60);
      }
    },
  };

  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}

export function usePosSession(): PosSessionContextValue {
  const ctx = useContext(PosSessionContext);
  if (!ctx) throw new Error("usePosSession must be used within PosSessionProvider.");
  return ctx;
}
