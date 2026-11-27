interface WindowTabLockState {
  tabId: string;
  acquired: boolean;
  requested: boolean;
  releaseLock?: () => void;
}

const TAB_LOCK_RETRY_DELAYS_MS = [150, 150, 200] as const;

export function getWindowTabLockState(): WindowTabLockState {
  const win = window as Window & { __japraPosTabLock?: WindowTabLockState };
  if (!win.__japraPosTabLock) {
    const tabId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    win.__japraPosTabLock = { tabId, acquired: false, requested: false };
  }
  return win.__japraPosTabLock;
}

export function releaseSingleTabLock(): void {
  if (typeof window === "undefined") return;
  const state = getWindowTabLockState();
  state.acquired = false;
  state.requested = false;
  if (state.releaseLock) {
    const release = state.releaseLock;
    state.releaseLock = undefined;
    release();
  }
}

export function ensureSingleTabLock(
  onBlocked: () => void,
  onAcquired: () => void,
  isCancelled?: () => boolean,
  attempt = 0,
): void {
  if (typeof navigator === "undefined" || !navigator.locks) return;
  if (isCancelled?.()) return;
  const state = getWindowTabLockState();
  if (state.acquired) {
    onAcquired();
    return;
  }
  if (state.requested) return;
  state.requested = true;

  void navigator.locks
    .request("japra-pos-single-tab", { ifAvailable: true }, async (lock) => {
      state.requested = false;
      if (isCancelled?.()) return;
      if (!lock) {
        const retryDelay = TAB_LOCK_RETRY_DELAYS_MS[attempt];
        if (retryDelay !== undefined) {
          window.setTimeout(() => {
            ensureSingleTabLock(onBlocked, onAcquired, isCancelled, attempt + 1);
          }, retryDelay);
          return;
        }
        onBlocked();
        return;
      }
      state.acquired = true;
      onAcquired();
      await new Promise<void>((resolve) => {
        state.releaseLock = resolve;
      });
      state.acquired = false;
      state.releaseLock = undefined;
    })
    .catch(() => {
      state.requested = false;
    });
}
