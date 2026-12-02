import type { PosCatalogProductDto } from "@japra/api-contract";
import type { DeviceSecurityStateRecord, PosStoreName } from "./indexedDbTypes";

export * from "./indexedDbTypes";

const DB_NAME = "japra_pos_v1";
const DB_VERSION = 1;
const IDB_OPEN_TIMEOUT_MS = 5_000;
let dbPromise: Promise<IDBDatabase> | null = null;

function openPosDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable in current runtime."));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      dbPromise = null;
      reject(err);
    };

    const timer = window.setTimeout(() => fail(new Error("Timed out opening IndexedDB.")), IDB_OPEN_TIMEOUT_MS);
    let req: IDBOpenDBRequest;
    try {
      req = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      window.clearTimeout(timer);
      fail(err instanceof Error ? err : new Error("Failed to open IndexedDB."));
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("catalog_items")) {
        const store = db.createObjectStore("catalog_items", { keyPath: "id" });
        store.createIndex("sku", "sku", { unique: false });
        store.createIndex("barcode", "barcode", { unique: false });
      }
      if (!db.objectStoreNames.contains("offline_orders")) {
        const store = db.createObjectStore("offline_orders", { keyPath: "client_generated_uuid" });
        store.createIndex("pos_shift_id", "pos_shift_id", { unique: false });
        store.createIndex("sync_status", "sync_status", { unique: false });
      }
      if (!db.objectStoreNames.contains("offline_shifts")) {
        const store = db.createObjectStore("offline_shifts", { keyPath: "id" });
        store.createIndex("status", "status", { unique: false });
      }
      if (!db.objectStoreNames.contains("held_bills")) {
        const store = db.createObjectStore("held_bills", { keyPath: "id" });
        store.createIndex("updated_at", "updated_at", { unique: false });
      }
      if (!db.objectStoreNames.contains("pin_verifiers")) db.createObjectStore("pin_verifiers", { keyPath: "user_id" });
      if (!db.objectStoreNames.contains("device_security_state")) db.createObjectStore("device_security_state", { keyPath: "key" });
    };

    req.onblocked = () => { window.clearTimeout(timer); fail(new Error("IndexedDB open request is blocked.")); };
    req.onsuccess = () => {
      window.clearTimeout(timer);
      if (settled) { req.result.close(); return; }
      settled = true;
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      db.onclose = () => { dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { window.clearTimeout(timer); fail(req.error ?? new Error("Failed to open IndexedDB.")); };
  });

  return dbPromise;
}

async function runTx<T>(
  storeName: PosStoreName,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T> {
  const db = await openPosDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let resultValue: T;
    const req = executor(store);
    if (req) {
      req.onsuccess = () => { resultValue = req.result; };
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request error."));
    }
    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction error."));
  });
}

export async function idbGetAll<T>(storeName: PosStoreName): Promise<T[]> {
  if (typeof window === "undefined") return [];
  const res = await runTx<T[]>(storeName, "readonly", (store) => store.getAll() as IDBRequest<T[]>);
  return Array.isArray(res) ? res : [];
}

export async function idbGet<T>(storeName: PosStoreName, key: string): Promise<T | undefined> {
  if (typeof window === "undefined") return undefined;
  return runTx<T | undefined>(storeName, "readonly", (store) => store.get(key) as IDBRequest<T | undefined>);
}

export async function idbPut<T>(storeName: PosStoreName, record: T): Promise<void> {
  if (typeof window === "undefined") return;
  await runTx(storeName, "readwrite", (store) => { store.put(record); });
}

export async function idbDelete(storeName: PosStoreName, key: string): Promise<void> {
  if (typeof window === "undefined") return;
  await runTx(storeName, "readwrite", (store) => { store.delete(key); });
}

export async function idbReplaceAll<T>(storeName: PosStoreName, records: readonly T[]): Promise<void> {
  if (typeof window === "undefined") return;
  await runTx(storeName, "readwrite", (store) => {
    store.clear();
    for (const r of records) store.put(r);
  });
}

export async function setSecurityState<T>(key: string, value: T): Promise<void> {
  await idbPut<DeviceSecurityStateRecord<T>>("device_security_state", {
    key,
    value,
    updated_at: new Date().toISOString(),
  });
}

export async function getSecurityState<T>(key: string): Promise<T | null> {
  const rec = await idbGet<DeviceSecurityStateRecord<T>>("device_security_state", key);
  return rec ? rec.value : null;
}

export async function saveCatalogSnapshot(items: readonly PosCatalogProductDto[]): Promise<void> {
  await idbReplaceAll("catalog_items", items);
}
