"use client";

import { useEffect } from "react";
import { isScrollRestorePending } from "./scroll-restoration";
import { MQ } from "./tokens";

type IdleCleanup = (() => void) | void;

type UseIdleEffectOptions = {
  fallbackMs?: number;
  respectReducedMotion?: boolean;
};

/**
 * Schedules an async effect on browser idle (`requestIdleCallback` with timeout fallback)
 * and handles cancellation + cleanup safely on unmount.
 */
export function useIdleEffect(
  effect: (isCancelled: () => boolean) => Promise<IdleCleanup> | IdleCleanup,
  { fallbackMs = 150, respectReducedMotion = true }: UseIdleEffectOptions = {},
) {
  useEffect(() => {
    if (respectReducedMotion && window.matchMedia(MQ.reduce).matches) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const run = () => {
      if (cancelled) return;
      void Promise.resolve(effect(() => cancelled)).then((fn) => {
        if (cancelled) {
          fn?.();
          return;
        }
        cleanup = fn ?? undefined;
      });
    };

    if (isScrollRestorePending()) {
      const rafId = window.requestAnimationFrame(run);
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
        cleanup?.();
      };
    }

    const scheduleIdle =
      window.requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, fallbackMs));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;

    const idleId = scheduleIdle(run);

    return () => {
      cancelled = true;
      cancelIdle(idleId);
      cleanup?.();
    };
  }, [effect, fallbackMs, respectReducedMotion]);
}

