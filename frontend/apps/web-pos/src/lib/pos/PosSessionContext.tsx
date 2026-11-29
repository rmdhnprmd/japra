"use client";

import type { PosBootstrapDto, PosCatalogProductDto, PosOrderDto } from "@japra/api-contract";
import { roundRupiah } from "@japra/shared";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { setDpopClockOffsetMs, sha256Hex } from "./crypto";
import { printThermalReceipt } from "./escposPrint";
import {
  IDLE_TIMEOUT_MS,
  persistIdleLockState,
  readPersistedIdleLockState,
  shouldLockOnRestore,
  writeLocalIdleLockState,
} from "./idleLockStorage";
import {
  getSecurityState,
  idbDelete,
  idbGetAll,
  saveCatalogSnapshot,
  setSecurityState,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import { evaluateOfflineGuard } from "./leaseGuard";
import {
  exchangePosHandoff,
  extractPosApiError,
  extractPosApiRuleCode,
  fetchPosBootstrap,
  type PosCredentials,
} from "./posApiClient";
import {
  buildEncryptedBackupFile,
  performCashMovement,
  performSameShiftVoid,
  performShiftClose,
  performShiftOpen,
  recordLocalOrderSale,
} from "./posCheckoutActions";
import {
  DEFAULT_LEASE_STATE,
  type PosBootstrapRefreshResult,
  type PosSessionContextValue,
} from "./posContextTypes";
import { loadAndReconcilePosStores } from "./posStoreSync";
import { executeSingleBatchSync, LEASE_STATE_KEY, type BatchSyncOutcome } from "./posSyncWorker";
import { ensureSingleTabLock, getWindowTabLockState, releaseSingleTabLock } from "./posTabLock";
import { usePosCartState } from "./usePosCartState";
import { usePosHeldBillTabs } from "./usePosHeldBillTabs";
import { usePosSyncLoop } from "./usePosSyncLoop";
import { usePosTerminalAuth } from "./usePosTerminalAuth";

export type { PosBootstrapRefreshResult, PosSessionContextValue };

const CREDS_KEY = "pos_credentials";
const BOOTSTRAP_KEY = "pos_bootstrap_snapshot";

const PosSessionContext = createContext<PosSessionContextValue | null>(null);

export function PosSessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [credentials, setCredentials] = useState<PosCredentials>({ deviceId: null, deviceToken: null });
  const [bootstrap, setBootstrap] = useState<PosBootstrapDto | null>(null);
  const [catalog, setCatalog] = useState<PosCatalogProductDto[]>([]);
  const [activeShift, setActiveShift] = useState<OfflineShiftRecord | null>(null);
  const [shiftOrders, setShiftOrders] = useState<OfflineOrderRecord[]>([]);
  const [pendingOrders, setPendingOrders] = useState<OfflineOrderRecord[]>([]);
  const [pendingShifts, setPendingShifts] = useState<OfflineShiftRecord[]>([]);
  const [verifiers, setVerifiers] = useState<StoredPinVerifierRecord[]>([]);
  const [leaseState, setLeaseState] = useState<PosStoredLeaseState>(DEFAULT_LEASE_STATE);
  const [isIdleLocked, setIsIdleLocked] = useState(false);
  const [isSwitchCashierOpen, setIsSwitchCashierOpen] = useState(false);
  const [duplicateTabBlocked, setDuplicateTabBlocked] = useState(false);
  const [hardSuspendedNotice, setHardSuspendedNotice] = useState(false);
  const [decommissionedNotice, setDecommissionedNotice] = useState(false);
  const [activePrintMode, setActivePrintMode] = useState<"receipt" | "shift_summary">("receipt");
  const [lastPrintedReceipt, setLastPrintedReceipt] = useState<{
    order: PosOrderDto;
    cashTendered?: number;
    changeAmount?: number;
  } | null>(null);
  const [syncBannerError, setSyncBannerError] = useState<string | null>(null);

  const retryAttemptRef = useRef(0);
  const isSyncingRef = useRef(false);
  const wasOnlineRef = useRef(true);
  const credentialsRef = useRef<PosCredentials>(credentials);
  const bootstrapRef = useRef<PosBootstrapDto | null>(bootstrap);
  const leaseStateRef = useRef<PosStoredLeaseState>(leaseState);
  const isIdleLockedRef = useRef(isIdleLocked);
  const lastActivityAtRef = useRef<number>(0);
  const lastPersistedActivityAtRef = useRef<number>(0);

  useEffect(() => { credentialsRef.current = credentials; }, [credentials]);
  useEffect(() => { bootstrapRef.current = bootstrap; }, [bootstrap]);
  useEffect(() => {
    leaseStateRef.current = leaseState;
    setDpopClockOffsetMs(leaseState.manual_clock_offset_ms || 0);
  }, [leaseState]);

  const cart = usePosCartState(bootstrap);
  const heldTabsRef = useRef<(bills: Awaited<ReturnType<typeof loadAndReconcilePosStores>>["heldBills"]) => void>(() => {});

  const reloadLocalStores = useCallback(async (snap?: PosBootstrapDto | null, snapIsFresh = false) => {
    const loaded = await loadAndReconcilePosStores(snap, snapIsFresh);
    setCatalog(loaded.catalog);
    heldTabsRef.current(loaded.heldBills);
    setVerifiers(loaded.verifiers);
    if (loaded.storedLease) setLeaseState(loaded.storedLease);
    setActiveShift(loaded.activeShift);
    setPendingShifts(loaded.pendingShifts);
    setPendingOrders(loaded.pendingOrders);
    setShiftOrders(loaded.shiftOrders);
  }, []);

  const heldTabs = usePosHeldBillTabs({ cart, catalog, bootstrap, reloadLocalStores });
  useEffect(() => {
    heldTabsRef.current = heldTabs.setHeldBills;
  }, [heldTabs.setHeldBills]);

  const lockSession = useCallback(() => {
    const activityAt = lastActivityAtRef.current > 0 ? lastActivityAtRef.current : Date.now();
    lastActivityAtRef.current = activityAt;
    isIdleLockedRef.current = true;
    setIsIdleLocked(true);
    void persistIdleLockState({ locked: true, lastActivityAt: activityAt });
  }, []);

  const unlockSession = useCallback(async () => {
    const now = Date.now();
    lastActivityAtRef.current = now;
    lastPersistedActivityAtRef.current = now;
    isIdleLockedRef.current = false;
    setIsIdleLocked(false);
    await persistIdleLockState({ locked: false, lastActivityAt: now });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleAfterPrint = () => setActivePrintMode("receipt");
    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, []);

  const refreshBootstrapWithCreds = useCallback(
    async (creds: PosCredentials): Promise<PosBootstrapRefreshResult> => {
      if (!creds.deviceId) return { ok: false, error: "Perangkat POS belum terikat ke cabang." };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        return { ok: false, offline: true, error: "Koneksi jaringan tidak tersedia." };
      }
      const res = await fetchPosBootstrap(creds, creds.deviceId);
      if (!res.ok || !res.data.data) {
        if (res.networkError) setIsOnline(false);
        else if (res.status === 401) {
          setSyncBannerError("Sesi login berakhir (401). Masuk ulang di halaman Login untuk melanjutkan sinkronisasi.");
        }
        const ruleCode = extractPosApiRuleCode(res.data);
        const error = extractPosApiError(res.data, "Gagal memuat sesi terminal POS.");
        if (ruleCode === "BRANCH_CONTEXT_MISMATCH" || ruleCode === "POS_DEVICE_NOT_REGISTERED") {
          setBootstrap(null);
          await idbDelete("device_security_state", BOOTSTRAP_KEY);
        }
        return { ok: false, offline: Boolean(res.networkError), status: res.status, ruleCode, error };
      }

      setIsOnline(true);
      setSyncBannerError(null);
      const dto = res.data.data;
      setBootstrap(dto);
      setDecommissionedNotice(dto.device.status === "DECOMMISSIONED");
      setHardSuspendedNotice(dto.tenant.status === "HARD_SUSPENDED");
      await setSecurityState(BOOTSTRAP_KEY, dto);
      await saveCatalogSnapshot(dto.catalog);

      const revokedSet = new Set(dto.revoked_manager_ids);
      const pinRecords: StoredPinVerifierRecord[] = [
        ...dto.cashier_pin_verifiers.map((v) => ({ ...v, pin_role: "CASHIER" as const, is_revoked: revokedSet.has(v.user_id) })),
        ...dto.manager_pin_verifiers.map((v) => ({ ...v, pin_role: "MANAGER" as const, is_revoked: revokedSet.has(v.user_id) })),
      ];
      const { idbReplaceAll } = await import("./indexedDb");
      await idbReplaceAll("pin_verifiers", pinRecords);

      const prevLease = (await getSecurityState<PosStoredLeaseState>(LEASE_STATE_KEY)) ?? DEFAULT_LEASE_STATE;
      if (prevLease.offline_actor_switched && bootstrapRef.current && dto.actor.id !== bootstrapRef.current.actor.id) {
        lockSession();
        setSyncBannerError(
          `Operator offline (${bootstrapRef.current.actor.full_name}) berbeda dengan sesi server (${dto.actor.full_name}). Verifikasi PIN atau Ganti Kasir untuk melanjutkan.`,
        );
      }
      const nextLease: PosStoredLeaseState = {
        ...prevLease,
        lease: dto.offline_quota_lease,
        last_online_sync_at: dto.server_time_utc,
        last_seen_monotonic_ms: Date.now(),
        manual_clock_offset_ms: 0,
        manual_clock_calibrated: false,
        offline_actor_switched: false,
      };
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      setLeaseState(nextLease);
      await reloadLocalStores(dto, true);
      return { ok: true };
    },
    [lockSession, reloadLocalStores],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        void navigator.serviceWorker.register("/sw.js?env=prod").catch(() => undefined);
      } else {
        void navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister()))).catch(() => undefined);
      }
    }

    let cancelled = false;
    const isCancelled = () => cancelled;
    const tabState = getWindowTabLockState();
    const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("japra-pos-tab") : null;
    if (bc) {
      bc.postMessage({ type: "POS_TAB_HELLO", tabId: tabState.tabId });
      bc.onmessage = (ev) => {
        const msg = ev.data as { type?: string; tabId?: string } | null;
        if (!msg || msg.tabId === tabState.tabId) return;
        if (msg.type === "POS_TAB_HELLO" && tabState.acquired) bc.postMessage({ type: "POS_TAB_ACTIVE", tabId: tabState.tabId });
        else if (msg.type === "POS_TAB_ACTIVE" && !tabState.acquired) setDuplicateTabBlocked(true);
        else if (msg.type === "POS_TAB_BYE") ensureSingleTabLock(() => setDuplicateTabBlocked(true), () => setDuplicateTabBlocked(false), isCancelled);
      };
    }

    const handlePageHide = () => {
      if (lastActivityAtRef.current > 0 || isIdleLockedRef.current) {
        writeLocalIdleLockState({ locked: isIdleLockedRef.current, lastActivityAt: lastActivityAtRef.current > 0 ? lastActivityAtRef.current : Date.now() });
      }
      releaseSingleTabLock();
      bc?.postMessage({ type: "POS_TAB_BYE", tabId: tabState.tabId });
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);
    ensureSingleTabLock(() => setDuplicateTabBlocked(true), () => setDuplicateTabBlocked(false), isCancelled);

    const init = async () => {
      const browserOnline = typeof navigator !== "undefined" ? navigator.onLine : false;
      setIsOnline(browserOnline);
      wasOnlineRef.current = browserOnline;
      try {
        const handoff = new URLSearchParams(window.location.search).get("handoff_code");
        let handoffExchanged = false;
        let activeCreds = (await getSecurityState<PosCredentials>(CREDS_KEY)) ?? { deviceId: null, deviceToken: null };
        if (handoff) {
          window.history.replaceState(null, "", window.location.pathname);
          const ex = await exchangePosHandoff({ handoff_code: handoff, device_id: activeCreds.deviceId, sandbox_preview: true });
          if (ex.ok && ex.data.device_id) {
            activeCreds = { deviceId: ex.data.device_id, deviceToken: ex.data.device_bearer_token ?? ex.data.device_token ?? null };
            await setSecurityState(CREDS_KEY, activeCreds);
            handoffExchanged = true;
          } else {
            setSyncBannerError(
              extractPosApiError(ex.data, "Gagal menukarkan tiket handoff POS. Silakan login ulang."),
            );
          }
        }
        if (cancelled) return;
        setCredentials(activeCreds);

        if (handoffExchanged) {
          await unlockSession();
        } else {
          const now = Date.now();
          const persistedLock = await readPersistedIdleLockState();
          if (cancelled) return;
          if (shouldLockOnRestore(persistedLock, now, IDLE_TIMEOUT_MS)) {
            const activityAt = persistedLock?.lastActivityAt ?? now;
            lastActivityAtRef.current = activityAt;
            isIdleLockedRef.current = true;
            setIsIdleLocked(true);
            if (!persistedLock?.locked) void persistIdleLockState({ locked: true, lastActivityAt: activityAt });
          } else {
            const activityAt = persistedLock ? Math.min(persistedLock.lastActivityAt, now) : now;
            lastActivityAtRef.current = activityAt;
            lastPersistedActivityAtRef.current = persistedLock ? activityAt : now;
            if (!persistedLock) writeLocalIdleLockState({ locked: false, lastActivityAt: activityAt });
          }
        }

        const cachedBoot = await getSecurityState<PosBootstrapDto>(BOOTSTRAP_KEY);
        if (cancelled) return;
        if (cachedBoot) setBootstrap(cachedBoot);
        await reloadLocalStores(cachedBoot, false);
        if (cancelled) return;
        if (cachedBoot) {
          setReady(true);
          if (browserOnline && activeCreds.deviceId) void refreshBootstrapWithCreds(activeCreds);
          return;
        }
        if (browserOnline && activeCreds.deviceId) await refreshBootstrapWithCreds(activeCreds);
      } catch {
        // Keep cached/default state usable
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    void init();
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
      bc?.close();
    };
  }, [refreshBootstrapWithCreds, reloadLocalStores, unlockSession]);

  const triggerSyncNow = useCallback(async (): Promise<BatchSyncOutcome> => {
    const creds = credentialsRef.current;
    if (!creds.deviceId) return { syncedCount: 0, failedReason: "Perangkat POS belum terikat." };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      return { syncedCount: 0, offline: true };
    }
    if (isSyncingRef.current) return { syncedCount: 0, stillProcessing: true };
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncBannerError(null);
    let totalSynced = 0;
    let totalSyncedShifts = 0;
    let lastOutcome: BatchSyncOutcome = { syncedCount: 0 };

    try {
      for (let chunk = 0; chunk < 20; chunk += 1) {
        const outcome = await executeSingleBatchSync(creds, leaseStateRef.current);
        lastOutcome = outcome;
        if (outcome.offline) { setIsOnline(false); break; }
        if (outcome.decommissioned) setDecommissionedNotice(true);
        if (outcome.hardSuspended) setHardSuspendedNotice(true);
        if (outcome.clockTampered) setLeaseState((prev) => ({ ...prev, clock_tampered: true }));
        if (outcome.failedReason) {
          retryAttemptRef.current += 1;
          setSyncBannerError(outcome.failedReason);
          break;
        }
        totalSynced += outcome.syncedCount;
        totalSyncedShifts += outcome.syncedShiftsCount ?? 0;
        if (outcome.stillProcessing || !outcome.hasRemainingPending || outcome.syncedCount === 0) break;
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }

    if (lastOutcome.offline) return lastOutcome;
    if (totalSynced > 0) {
      retryAttemptRef.current = 0;
      const nextLease: PosStoredLeaseState = {
        ...leaseStateRef.current,
        last_online_sync_at: new Date().toISOString(),
        ...(!lastOutcome.hasRemainingPending ? { offline_closed_shifts_count: 0 } : {}),
      };
      setLeaseState(nextLease);
      await setSecurityState(LEASE_STATE_KEY, nextLease);
      await refreshBootstrapWithCreds(creds);
    } else {
      if (lastOutcome.stillProcessing) retryAttemptRef.current = Math.min(retryAttemptRef.current + 1, 3);
      await reloadLocalStores(bootstrapRef.current, false);
    }
    return { ...lastOutcome, syncedCount: totalSynced, syncedShiftsCount: totalSyncedShifts };
  }, [refreshBootstrapWithCreds, reloadLocalStores]);

  const pendingQueueCount = pendingOrders.length + pendingShifts.length;
  usePosSyncLoop({
    credentials, credentialsRef, bootstrap, bootstrapRef, leaseState, setLeaseState,
    isOnline, setIsOnline, pendingQueueCount, wasOnlineRef, retryAttemptRef,
    isIdleLockedRef, lastActivityAtRef, lastPersistedActivityAtRef, setIsIdleLocked,
    lockSession, refreshBootstrapWithCreds, reloadLocalStores, triggerSyncNow,
  });

  const adjustLocalCatalogStock = useCallback(async (deltas: ReadonlyArray<{ product_id: string; baseQtyDelta: number }>) => {
    if (deltas.length === 0) return;
    const deltaMap = new Map<string, number>();
    for (const d of deltas) deltaMap.set(d.product_id, (deltaMap.get(d.product_id) ?? 0) + d.baseQtyDelta);
    const currentCatalog = await idbGetAll<PosCatalogProductDto>("catalog_items");
    const updatedCatalog = currentCatalog.map((item) => {
      const delta = deltaMap.get(item.id);
      if (!delta || !item.is_stock_tracked) return item;
      return {
        ...item,
        on_hand_qty: Math.round((item.on_hand_qty + delta) * 10000) / 10000,
        available_qty: Math.round((item.available_qty + delta) * 10000) / 10000,
      };
    });
    await saveCatalogSnapshot(updatedCatalog);
    setCatalog(updatedCatalog);
  }, []);

  const guard = useMemo(
    () => evaluateOfflineGuard(leaseState, isOnline, bootstrap?.branch.offline_sales_limit_hours ?? 72),
    [bootstrap?.branch.offline_sales_limit_hours, isOnline, leaseState],
  );
  const offlineSwitchCandidates = useMemo(() => verifiers.filter((v) => !v.is_revoked), [verifiers]);
  const hasManagerVerifier = useMemo(() => verifiers.some((v) => v.pin_role === "MANAGER" && !v.is_revoked), [verifiers]);
  const authActions = usePosTerminalAuth({
    credentials, setCredentials, bootstrap, setBootstrap, verifiers, leaseState, setLeaseState, isOnline,
    setIsSwitchCashierOpen, lockSession, unlockSession,
  });

  const value: PosSessionContextValue = {
    ready, isOnline, isSyncing,
    syncState: !isOnline ? "offline" : isSyncing || pendingQueueCount > 0 ? "syncing" : "online_synced",
    bootstrap, credentials, catalog, activeShift, shiftOrders, pendingOrders, pendingShifts,
    pendingQueueCount, heldBills: heldTabs.heldBills,
    cartLines: cart.cartLines, cartDiscountAmount: cart.cartDiscountAmount,
    selectedCustomer: cart.selectedCustomer, orderType: cart.orderType,
    orderLabel: cart.orderLabel, activeBillLabel: cart.activeBillLabel, cartTotals: cart.cartTotals,
    leaseState, guard, isIdleLocked, isSwitchCashierOpen, offlineSwitchCandidates, hasManagerVerifier,
    duplicateTabBlocked, hardSuspendedNotice, decommissionedNotice,
    actorHasPinVerifier: Boolean(bootstrap && verifiers.some((v) => v.user_id === bootstrap.actor.id)),
    activePrintMode, lastPrintedReceipt, syncBannerError,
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
    refreshBootstrap: () => refreshBootstrapWithCreds(credentials),
    markOffline: () => setIsOnline(false),
    addProductToCart: cart.addProductToCart,
    updateLineQty: cart.updateLineQty,
    changeLineUom: cart.changeLineUom,
    updateLineNote: cart.updateLineNote,
    setCartDiscountAmount: cart.setCartDiscountAmount,
    setSelectedCustomer: cart.setSelectedCustomer,
    setOrderType: cart.setOrderType,
    setOrderLabel: cart.setOrderLabel,
    clearCart: cart.clearCart,
    holdCurrentBill: heldTabs.holdCurrentBill,
    resumeHeldBill: heldTabs.resumeHeldBill,
    discardHeldBill: heldTabs.discardHeldBill,
    switchToOrderTab: heldTabs.switchToOrderTab,
    startNewOrderTab: heldTabs.startNewOrderTab,
    completeLocalSale: async (paymentMethod, cashTendered, abortedQrisIntentId) => {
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
    lockTerminal: lockSession,
    unlockTerminal: authActions.unlockTerminal,
    completeOnlineLogin: unlockSession,
    calibrateClock: authActions.calibrateClock,
    switchCashier: authActions.switchCashier,
    switchCashierOffline: authActions.switchCashierOffline,
    closeSwitchCashierModal: () => setIsSwitchCashierOpen(false),
    forceOnlineSwitchCashier: authActions.forceOnlineSwitchCashier,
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

  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}

export function usePosSession(): PosSessionContextValue {
  const ctx = useContext(PosSessionContext);
  if (!ctx) throw new Error("usePosSession must be used within PosSessionProvider.");
  return ctx;
}
