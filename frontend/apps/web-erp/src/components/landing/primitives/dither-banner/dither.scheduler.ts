/**
 * Shared low-frequency idle scheduler for visible BlueprintDitherBanner canvases.
 * Coalesces all idle banners onto one ~12fps timer + single rAF tick so multiple
 * banners in the viewport trigger only one GPU compositor commit per idle frame.
 */

export const IDLE_TICK_MS = 1000 / 12; // ~83ms (12fps) — crisp retro cadence, 60% fewer GPU uploads than 30fps.

type IdleSubscriber = (now: number) => void;

const subscribers = new Set<IdleSubscriber>();
let timerId: number | null = null;
let rafId: number | null = null;

function flushSubscribers(now: number) {
  rafId = null;
  if (subscribers.size === 0) return;

  // Snapshot in case a subscriber unsubscribes during its paint callback.
  const callbacks = Array.from(subscribers);
  for (let i = 0; i < callbacks.length; i++) {
    callbacks[i](now);
  }

  if (subscribers.size > 0) {
    armTimer();
  }
}

function armTimer() {
  if (timerId !== null || rafId !== null || subscribers.size === 0) return;
  timerId = window.setTimeout(() => {
    timerId = null;
    if (subscribers.size === 0) return;
    rafId = window.requestAnimationFrame(flushSubscribers);
  }, IDLE_TICK_MS);
}

export function subscribeIdleTick(cb: IdleSubscriber): void {
  subscribers.add(cb);
  armTimer();
}

export function unsubscribeIdleTick(cb: IdleSubscriber): void {
  subscribers.delete(cb);
  if (subscribers.size === 0) {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
}

