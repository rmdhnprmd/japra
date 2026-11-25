export const SCROLL_STORAGE_KEY = "japra:landing:scrollY";
export const SCROLL_RESTORED_EVENT = "japra:scroll-restored";
export const TOP_SCROLL_RESTORE_THRESHOLD_PX = 48;

export type PinStage = "bridge" | "capabilities" | "modules-seam" | "architecture";

const REQUIRED_PIN_STAGES: readonly PinStage[] = [
  "bridge",
  "capabilities",
  "modules-seam",
  "architecture",
];

declare global {
  interface Window {
    __japraRestoreScrollY?: number;
  }
}

const readyStages = new Set<PinStage>();
const readinessListeners = new Set<() => void>();

export function getPendingRestoreScrollY(): number | null {
  if (typeof window === "undefined") return null;
  const y = window.__japraRestoreScrollY;
  if (typeof y !== "number" || !Number.isFinite(y) || y < TOP_SCROLL_RESTORE_THRESHOLD_PX) {
    return null;
  }
  return y;
}

export function isScrollRestorePending(): boolean {
  if (typeof document === "undefined") return false;
  return (
    getPendingRestoreScrollY() !== null &&
    document.documentElement.getAttribute("data-scroll-restoring") === "1"
  );
}

export function areAllPinStagesReady(): boolean {
  return REQUIRED_PIN_STAGES.every((stage) => readyStages.has(stage));
}

export function markPinStageReady(stage: PinStage): void {
  if (readyStages.has(stage)) return;
  readyStages.add(stage);
  if (areAllPinStagesReady()) {
    readinessListeners.forEach((listener) => listener());
  }
}

export function resetPinStageReadiness(): void {
  readyStages.clear();
}

export function subscribePinStagesReady(listener: () => void): () => void {
  if (areAllPinStagesReady()) {
    queueMicrotask(listener);
    return () => {};
  }
  readinessListeners.add(listener);
  return () => {
    readinessListeners.delete(listener);
  };
}

export function clearPendingScrollRestore(): void {
  if (typeof window !== "undefined") {
    window.__japraRestoreScrollY = undefined;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "auto";
    }
  }
  if (typeof document !== "undefined") {
    document.documentElement.removeAttribute("data-scroll-restoring");
  }
}

export function saveLandingScrollY(y?: number): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== "/") return;
  if (isScrollRestorePending()) return;
  const targetY = Math.max(0, Math.round(y ?? window.scrollY));
  try {
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, String(targetY));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/**
 * Persists landing-page scroll position across throttled scroll ticks,
 * page lifecycle exits, and tab hides.
 */
export function attachLandingScrollPersistence(throttleMs = 120): () => void {
  let scrollThrottleTimerId: number | null = null;

  const handleScroll = () => {
    if (isScrollRestorePending() || scrollThrottleTimerId !== null) return;
    scrollThrottleTimerId = window.setTimeout(() => {
      scrollThrottleTimerId = null;
      saveLandingScrollY();
    }, throttleMs);
  };

  const handleFlush = () => {
    if (scrollThrottleTimerId !== null) {
      window.clearTimeout(scrollThrottleTimerId);
      scrollThrottleTimerId = null;
    }
    saveLandingScrollY();
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      handleFlush();
    }
  };

  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("pagehide", handleFlush);
  window.addEventListener("beforeunload", handleFlush);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    if (scrollThrottleTimerId !== null) {
      window.clearTimeout(scrollThrottleTimerId);
    }
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("pagehide", handleFlush);
    window.removeEventListener("beforeunload", handleFlush);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}

