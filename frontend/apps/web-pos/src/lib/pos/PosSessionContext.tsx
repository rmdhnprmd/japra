"use client";

import type { PosBootstrapDto, PosCatalogProductDto, PosOrderDto } from "@japra/api-contract";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { setDpopClockOffsetMs } from "./crypto";
import { persistIdleLockState } from "./idleLockStorage";
import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState, StoredPinVerifierRecord } from "./indexedDb";
import { evaluateOfflineGuard } from "./leaseGuard";
import type { PosCredentials } from "./posApiClient";
import { DEFAULT_LEASE_STATE, type PosBootstrapRefreshResult, type PosSessionContextValue } from "./posContextTypes";
import { loadAndReconcilePosStores } from "./posStoreSync";
import { usePosBootstrapAndInit } from "./usePosBootstrapAndInit";
import { usePosCartState } from "./usePosCartState";
import { usePosHeldBillTabs } from "./usePosHeldBillTabs";
import { usePosRealtimeEvents } from "./usePosRealtimeEvents";
import { usePosSessionActions } from "./usePosSessionActions";
import { usePosSyncLoop } from "./usePosSyncLoop";
import { usePosSyncRunner } from "./usePosSyncRunner";
import { usePosTerminalAuth } from "./usePosTerminalAuth";

export type { PosBootstrapRefreshResult, PosSessionContextValue };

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
  useEffect(() => { heldTabsRef.current = heldTabs.setHeldBills; }, [heldTabs.setHeldBills]);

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

  const { refreshBootstrapWithCreds } = usePosBootstrapAndInit({
    bootstrapRef, wasOnlineRef, isIdleLockedRef, lastActivityAtRef, lastPersistedActivityAtRef,
    setReady, setIsOnline, setCredentials, setBootstrap, setLeaseState, setIsIdleLocked,
    setDuplicateTabBlocked, setHardSuspendedNotice, setDecommissionedNotice, setSyncBannerError,
    lockSession, unlockSession, reloadLocalStores,
  });

  const triggerSyncNow = usePosSyncRunner({
    credentialsRef, bootstrapRef, leaseStateRef, isSyncingRef, retryAttemptRef,
    setIsOnline, setIsSyncing, setLeaseState, setDecommissionedNotice,
    setHardSuspendedNotice, setSyncBannerError, refreshBootstrapWithCreds, reloadLocalStores,
  });

  usePosRealtimeEvents({
    isOnline,
    credentials,
    credentialsRef,
    bootstrap,
    reloadLocalStores,
    refreshBootstrapWithCreds,
  });

  const pendingQueueCount = pendingOrders.length + pendingShifts.length;
  usePosSyncLoop({
    credentials, credentialsRef, bootstrap, bootstrapRef, leaseState, setLeaseState,
    isOnline, setIsOnline, pendingQueueCount, wasOnlineRef, retryAttemptRef,
    isIdleLockedRef, lastActivityAtRef, lastPersistedActivityAtRef, setIsIdleLocked,
    lockSession, refreshBootstrapWithCreds, reloadLocalStores, triggerSyncNow,
  });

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

  const sessionActions = usePosSessionActions({
    bootstrap, credentials, catalog, activeShift, shiftOrders, verifiers, leaseState, isOnline, guard, cart,
    retryAttemptRef, setCredentials, setCatalog, setActiveShift, setLeaseState, setIsOnline,
    setActivePrintMode, setLastPrintedReceipt, refreshBootstrapWithCreds, reloadLocalStores, triggerSyncNow, unlockSession,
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
    refreshBootstrap: () => refreshBootstrapWithCreds(credentials),
    markOffline: () => setIsOnline(false),
    addProductToCart: cart.addProductToCart, updateLineQty: cart.updateLineQty,
    changeLineUom: cart.changeLineUom, updateLineNote: cart.updateLineNote,
    setCartDiscountAmount: cart.setCartDiscountAmount, setSelectedCustomer: cart.setSelectedCustomer,
    setOrderType: cart.setOrderType, setOrderLabel: cart.setOrderLabel, clearCart: cart.clearCart,
    holdCurrentBill: heldTabs.holdCurrentBill, resumeHeldBill: heldTabs.resumeHeldBill,
    discardHeldBill: heldTabs.discardHeldBill, switchToOrderTab: heldTabs.switchToOrderTab,
    startNewOrderTab: heldTabs.startNewOrderTab, triggerSyncNow,
    lockTerminal: lockSession, unlockTerminal: authActions.unlockTerminal,
    completeOnlineLogin: unlockSession, calibrateClock: authActions.calibrateClock,
    switchCashier: authActions.switchCashier, switchCashierOffline: authActions.switchCashierOffline,
    closeSwitchCashierModal: () => setIsSwitchCashierOpen(false),
    forceOnlineSwitchCashier: authActions.forceOnlineSwitchCashier,
    ...sessionActions,
  };

  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}

export function usePosSession(): PosSessionContextValue {
  const ctx = useContext(PosSessionContext);
  if (!ctx) throw new Error("usePosSession must be used within PosSessionProvider.");
  return ctx;
}
