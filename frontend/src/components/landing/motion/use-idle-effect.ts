"use client";

import { useEffect } from "react";
import { isIntroActiveInDom, onIntroDoneOnce } from "./load-gsap";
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
 * Defers scheduling while Act 1 intro preloader is active so ScrollTrigger/Lenis setup
 * does not stall the `000% -> 100%` preloader animation.
 */
export function useIdleEffect(
  effect: (isCancelled: () => boolean) => Promise<IdleCleanup> | IdleCleanup,
  { fallbackMs = 150, respectReducedMotion = true }: UseIdleEffectOptions = {},
) {
  useEffect(() => {
    if (respectReducedMotion && window.matchMedia(MQ.reduce).matches) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;
    let scheduled = false;
    let idleId: number | null = null;
    let rafId: number | null = null;

    const scheduleIdle =
      window.requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, fallbackMs));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;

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

    const scheduleNow = () => {
      if (cancelled || scheduled) return;
      scheduled = true;
      if (isScrollRestorePending()) {
        rafId = window.requestAnimationFrame(run);
      } else {
        idleId = scheduleIdle(run);
      }
    };

    const cancelIntroWait =
      isIntroActiveInDom() && !isScrollRestorePending()
        ? onIntroDoneOnce(scheduleNow)
        : () => {};

    if (!isIntroActiveInDom() || isScrollRestorePending()) {
      scheduleNow();
    }

    return () => {
      cancelled = true;
      cancelIntroWait();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (idleId !== null) cancelIdle(idleId);
      cleanup?.();
    };
  }, [effect, fallbackMs, respectReducedMotion]);
}

