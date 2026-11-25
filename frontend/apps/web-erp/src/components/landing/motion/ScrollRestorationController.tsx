"use client";

import { useEffect } from "react";
import { loadScrollTrigger } from "./load-gsap";
import { syncScrollEngineImmediate } from "./scroll-control";
import {
  attachLandingScrollPersistence,
  clearPendingScrollRestore,
  getPendingRestoreScrollY,
  isScrollRestorePending,
  resetPinStageReadiness,
  saveLandingScrollY,
  SCROLL_RESTORED_EVENT,
  subscribePinStagesReady,
} from "./scroll-restoration";

const RESTORE_FALLBACK_TIMEOUT_MS = 900;

async function applyScrollRestore(
  isCancelled: () => boolean,
  onRafId: (id: number | null) => void,
): Promise<void> {
  const targetY = getPendingRestoreScrollY();
  if (targetY === null) {
    clearPendingScrollRestore();
    return;
  }

  try {
    const { ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    // First refresh computes final document height with all active pin-spacers.
    ScrollTrigger.refresh();

    await new Promise<void>((resolve) => {
      const id = window.requestAnimationFrame(() => {
        onRafId(null);
        resolve();
      });
      onRafId(id);
    });
    if (isCancelled()) return;

    const root = document.documentElement;
    const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
    const clampedY = Math.min(targetY, maxScroll);

    const prevScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ top: clampedY, behavior: "instant" as ScrollBehavior });
    root.style.scrollBehavior = prevScrollBehavior;

    // Second refresh snaps all ScrollTrigger scrubs, header pill, and nav tone to clampedY.
    ScrollTrigger.refresh();
    syncScrollEngineImmediate(clampedY);

    clearPendingScrollRestore();
    saveLandingScrollY(clampedY);
    window.dispatchEvent(new CustomEvent(SCROLL_RESTORED_EVENT));
  } catch {
    clearPendingScrollRestore();
  }
}

/**
 * Persists landing-page scroll position across reloads and restores it only after
 * all pinned GSAP ScrollTrigger spacers (`bridge`, `capabilities`, `architecture`)
 * have mounted and refreshed so the restored offset lands on the exact section.
 */
export function ScrollRestorationController() {
  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    let fallbackTimerId: number | null = null;
    let restored = false;

    const finishRestore = () => {
      if (cancelled || restored) return;
      restored = true;
      if (fallbackTimerId !== null) {
        window.clearTimeout(fallbackTimerId);
        fallbackTimerId = null;
      }
      void applyScrollRestore(
        () => cancelled,
        (id) => {
          rafId = id;
        },
      );
    };

    let unsubscribeReady: (() => void) | undefined;
    if (isScrollRestorePending()) {
      unsubscribeReady = subscribePinStagesReady(finishRestore);
      fallbackTimerId = window.setTimeout(finishRestore, RESTORE_FALLBACK_TIMEOUT_MS);
    } else {
      clearPendingScrollRestore();
      saveLandingScrollY();
    }

    const detachPersistence = attachLandingScrollPersistence();

    return () => {
      cancelled = true;
      unsubscribeReady?.();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (fallbackTimerId !== null) window.clearTimeout(fallbackTimerId);
      detachPersistence();
      resetPinStageReadiness();
    };
  }, []);

  return null;
}

