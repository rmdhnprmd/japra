import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosCrmCustomerDto,
  PosOrderDto,
  PosOrderType,
} from "@japra/api-contract";
import type { calculatePosCartTotals } from "@japra/shared";
import type {
  HeldBillRecord,
  OfflineOrderRecord,
  OfflineShiftRecord,
  PosStoredLeaseState,
  StoredPinVerifierRecord,
} from "./indexedDb";
import type { EvaluatedLeaseGuard } from "./leaseGuard";
import type { PosCredentials } from "./posApiClient";
import type { CartLine } from "./posCheckoutActions";
import type { LocalSaleOptions } from "./posOrderActions";
import type { BatchSyncOutcome } from "./posSyncWorker";

export const DEFAULT_LEASE_STATE: PosStoredLeaseState = {
  lease: null,
  last_online_sync_at: "",
  offline_closed_shifts_count: 0,
  last_seen_monotonic_ms: 0,
  manual_clock_offset_ms: 0,
  clock_tampered: false,
  manual_clock_calibrated: false,
};

export interface PosBootstrapRefreshResult {
  ok: boolean;
  offline?: boolean;
  status?: number;
  ruleCode?: string;
  error?: string;
}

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
  pendingShifts: OfflineShiftRecord[];
  pendingQueueCount: number;
  heldBills: HeldBillRecord[];
  cartLines: CartLine[];
  cartDiscountAmount: number;
  selectedCustomer: PosCrmCustomerDto | null;
  orderType: PosOrderType;
  orderLabel: string;
  activeBillLabel: string | null;
  cartTotals: ReturnType<typeof calculatePosCartTotals>;
  leaseState: PosStoredLeaseState;
  guard: EvaluatedLeaseGuard;
  isIdleLocked: boolean;
  isSwitchCashierOpen: boolean;
  offlineSwitchCandidates: StoredPinVerifierRecord[];
  hasManagerVerifier: boolean;
  duplicateTabBlocked: boolean;
  hardSuspendedNotice: boolean;
  decommissionedNotice: boolean;
  actorHasPinVerifier: boolean;
  activePrintMode: "receipt" | "shift_summary";
  lastPrintedReceipt: { order: PosOrderDto; cashTendered?: number; changeAmount?: number } | null;
  syncBannerError: string | null;
  setCredentialsAndReload: (
    deviceId: string,
    deviceToken: string | null,
    eoek?: string,
  ) => Promise<PosBootstrapRefreshResult>;
  refreshBootstrap: () => Promise<PosBootstrapRefreshResult>;
  markOffline: () => void;
  addProductToCart: (product: PosCatalogProductDto, uomName?: string) => void;
  updateLineQty: (productId: string, uomName: string, deltaOrExact: number, exact?: boolean) => void;
  changeLineUom: (productId: string, oldUom: string, newUom: string) => void;
  updateLineNote: (productId: string, uomName: string, note: string) => void;
  setCartDiscountAmount: (amt: number) => void;
  setSelectedCustomer: (c: PosCrmCustomerDto | null) => void;
  setOrderType: (type: PosOrderType) => void;
  setOrderLabel: (label: string) => void;
  clearCart: () => void;
  holdCurrentBill: (label?: string) => Promise<void>;
  resumeHeldBill: (billId: string) => Promise<void>;
  discardHeldBill: (billId: string) => Promise<void>;
  switchToOrderTab: (billId: string) => Promise<void>;
  startNewOrderTab: () => Promise<boolean>;
  completeLocalSale: (
    paymentMethod: PosOrderDto["payment_method"],
    cashTendered?: number,
    abortedQrisIntentId?: string | null,
    options?: LocalSaleOptions,
  ) => Promise<{ ok: boolean; order?: OfflineOrderRecord; message?: string }>;
  openShift: (
    openingFloat: number,
    isCoverShift: boolean,
    coverShiftReason: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  recordCashMovement: (
    eventType: "CASH_IN" | "CASH_OUT",
    amount: number,
    notes: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  closeShift: (
    actualCash: number,
    varianceResolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE",
    notes: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  voidOrder: (
    order: OfflineOrderRecord,
    managerPin: string,
    reason: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  triggerSyncNow: () => Promise<BatchSyncOutcome>;
  exportBackup: (eoek: string) => Promise<{ ok: boolean; message?: string }>;
  lockTerminal: () => void;
  unlockTerminal: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  completeOnlineLogin: () => Promise<void>;
  calibrateClock: (params: {
    managerPin: string;
    eoek: string;
    targetStoreIsoTime: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  switchCashier: () => Promise<void>;
  switchCashierOffline: (targetUserId: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  closeSwitchCashierModal: () => void;
  forceOnlineSwitchCashier: () => void;
  reprintOrder: (order: PosOrderDto, cashTendered?: number, changeAmount?: number) => Promise<void>;
  printShiftSummary: () => void;
}
