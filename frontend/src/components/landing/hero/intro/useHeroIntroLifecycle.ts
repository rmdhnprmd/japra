import { type RefObject, useEffect, useState } from "react";
import { loadSplitText } from "../../motion/load-gsap";
import { setScrollLocked } from "../../motion/scroll-control";
import { getPendingRestoreScrollY } from "../../motion/scroll-restoration";
import { MQ } from "../../motion/tokens";
import { preloadIntroMorphBinary } from "../core/geometry/introMorphBinary";
import type { HeroIntroLineOverlayHandle } from "./HeroIntroLineOverlay";
import {
  buildHeroIntroTimeline,
  TOP_SCROLL_THRESHOLD_PX,
} from "./heroIntroTimeline";

/** In-memory flag: skips preloader on client-side back-navigation, resets on full page reload. */
let hasPlayedIntroInPage = false;

/** Marks the cold-load Act 1 preloader as already completed during client-side route transitions. */
export function markHeroIntroPlayed(): void {
  hasPlayedIntroInPage = true;
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-intro-state", "done");
    document.documentElement.removeAttribute("data-intro-lines-docked");
  }
}

export type HeroIntroElementRefs = {
  overlayRef: RefObject<HTMLDivElement | null>;
  lineOverlayRef: RefObject<HeroIntroLineOverlayHandle | null>;
  hudWrapRef: RefObject<HTMLDivElement | null>;
  counterWrapRef: RefObject<HTMLDivElement | null>;
  counterRef: RefObject<HTMLSpanElement | null>;
};

function markIntroDone(rootEl: HTMLElement): void {
  rootEl.setAttribute("data-intro-state", "done");
  rootEl.removeAttribute("data-intro-lines-docked");
  setScrollLocked(false);
}

function shouldSkipHeroIntro(rootEl: HTMLElement): boolean {
  const hasTargetHash =
    Boolean(window.location.hash) && window.location.hash !== "#top";
  const hasTimedOut = rootEl.getAttribute("data-intro-timed-out") === "1";

  return (
    window.matchMedia(MQ.reduce).matches ||
    window.scrollY >= TOP_SCROLL_THRESHOLD_PX ||
    getPendingRestoreScrollY() !== null ||
    hasTargetHash ||
    hasTimedOut ||
    hasPlayedIntroInPage
  );
}

function createPosesReadyRace(timeoutMs = 350): {
  promise: Promise<void>;
  cancel: () => void;
} {
  let timerId: number | null = null;
  const cancel = () => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  const promise = new Promise<void>((resolve) => {
    timerId = window.setTimeout(() => {
      timerId = null;
      resolve();
    }, timeoutMs);

    void preloadIntroMorphBinary().finally(() => {
      cancel();
      resolve();
    });
  });

  return { promise, cancel };
}

function createWebglReadyRace(timeoutMs = 450): {
  promise: Promise<void>;
  cancel: () => void;
} {
  if (document.querySelector('[data-webgl-ready="true"]')) {
    return { promise: Promise.resolve(), cancel: () => {} };
  }

  let timerId: number | null = null;
  let resolved = false;
  let onReady: (() => void) | null = null;

  const cleanup = () => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (onReady) {
      window.removeEventListener("japra:hero-webgl-ready", onReady);
      onReady = null;
    }
  };

  const promise = new Promise<void>((resolve) => {
    const finish = () => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve();
    };

    onReady = finish;
    window.addEventListener("japra:hero-webgl-ready", finish, { once: true });
    timerId = window.setTimeout(finish, timeoutMs);
  });

  return {
    promise,
    cancel: () => {
      resolved = true;
      cleanup();
    },
  };
}

/**
 * Orchestrates Act 1 intro preloader eligibility, morph asset preloading,
 * GSAP timeline lifecycle, and safe cleanup/unlock on unmount or skip.
 */
export function useHeroIntroLifecycle({
  overlayRef,
  lineOverlayRef,
  hudWrapRef,
  counterWrapRef,
  counterRef,
}: HeroIntroElementRefs): boolean {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const rootEl = document.documentElement;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    if (shouldSkipHeroIntro(rootEl)) {
      markIntroDone(rootEl);
      queueMicrotask(() => {
        if (!cancelled) {
          setDismissed(true);
        }
      });
      return () => {
        cancelled = true;
        markIntroDone(rootEl);
      };
    }

    rootEl.setAttribute("data-intro-state", "pending");
    setScrollLocked(true);

    // Keep lines & corner nodes hidden until timeline begins smoothly converging from p=0
    lineOverlayRef.current?.measure();
    lineOverlayRef.current?.update(0);

    const posesRace = createPosesReadyRace();
    const webglRace = createWebglReadyRace();

    const init = async () => {
      try {
        const [{ gsap, SplitText }] = await Promise.all([
          loadSplitText(),
          posesRace.promise,
          webglRace.promise,
        ]);
        if (cancelled) return;

        cleanup = buildHeroIntroTimeline(
          gsap,
          SplitText,
          rootEl,
          {
            overlay: overlayRef.current,
            lineOverlay: lineOverlayRef.current,
            hudWrap: hudWrapRef.current,
            counterWrap: counterWrapRef.current,
            counterEl: counterRef.current,
          },
          () => {
            hasPlayedIntroInPage = true;
            if (!cancelled) {
              setDismissed(true);
            }
          },
          () => {
            hasPlayedIntroInPage = true;
          },
        );
      } catch {
        markIntroDone(rootEl);
        if (!cancelled) {
          setDismissed(true);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      posesRace.cancel();
      webglRace.cancel();
      if (cleanup) {
        cleanup();
      } else {
        markIntroDone(rootEl);
      }
    };
  }, [counterRef, counterWrapRef, hudWrapRef, lineOverlayRef, overlayRef]);

  return dismissed;
}

