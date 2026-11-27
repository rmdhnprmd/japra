import { getSecurityState, setSecurityState } from "./indexedDb";

export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
export const IDLE_LOCK_LOCAL_STORAGE_KEY = "japra:pos:idle_lock_v1";
export const IDLE_LOCK_IDB_KEY = "pos_idle_lock_state";

export interface PersistedIdleLockState {
  locked: boolean;
  lastActivityAt: number;
}

function parseIdleLockRecord(raw: unknown): PersistedIdleLockState | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<PersistedIdleLockState>;
  if (typeof candidate.locked !== "boolean") return null;
  if (typeof candidate.lastActivityAt !== "number" || !Number.isFinite(candidate.lastActivityAt) || candidate.lastActivityAt <= 0) {
    return null;
  }
  return {
    locked: candidate.locked,
    lastActivityAt: candidate.lastActivityAt,
  };
}

export function readLocalIdleLockState(): PersistedIdleLockState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(IDLE_LOCK_LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return parseIdleLockRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeLocalIdleLockState(state: PersistedIdleLockState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(IDLE_LOCK_LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export async function readPersistedIdleLockState(): Promise<PersistedIdleLockState | null> {
  const local = readLocalIdleLockState();
  let idb: PersistedIdleLockState | null = null;
  try {
    idb = parseIdleLockRecord(await getSecurityState<PersistedIdleLockState>(IDLE_LOCK_IDB_KEY));
  } catch {
    idb = null;
  }

  if (!local && !idb) return null;

  // Treat terminal as locked if either store recorded a lock, so instant reloads or partial clears cannot bypass it.
  const locked = Boolean(local?.locked || idb?.locked);
  const timestamps = [local?.lastActivityAt, idb?.lastActivityAt].filter(
    (ts): ts is number => typeof ts === "number" && Number.isFinite(ts) && ts > 0,
  );
  const lastActivityAt = timestamps.length > 0 ? Math.max(...timestamps) : Date.now();

  return { locked, lastActivityAt };
}

export async function persistIdleLockState(
  state: PersistedIdleLockState,
  includeIndexedDb = true,
): Promise<void> {
  writeLocalIdleLockState(state);
  if (!includeIndexedDb) return;
  try {
    await setSecurityState(IDLE_LOCK_IDB_KEY, state);
  } catch {
    // Keep localStorage copy even if IndexedDB write fails
  }
}

export function shouldLockOnRestore(
  persisted: PersistedIdleLockState | null,
  nowMs: number,
  idleTimeoutMs = IDLE_TIMEOUT_MS,
): boolean {
  if (!persisted) return false;
  if (persisted.locked) return true;
  return nowMs - persisted.lastActivityAt >= idleTimeoutMs;
}
