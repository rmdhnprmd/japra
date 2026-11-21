"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { loadScrollTrigger } from "../motion/load-gsap";
import { scrollToY } from "../motion/scroll-control";
import { markPinStageReady } from "../motion/scroll-restoration";
import { MQ } from "../motion/tokens";
import { useIdleEffect } from "../motion/use-idle-effect";
import { CLOSING_POINTER_THRESHOLD, computeClosingReveal } from "./cylinderMath";
import { applyStageOverlay, syncActiveItemA11y, syncDrumItemPoses } from "./drumDom";
import {
  createDrumRuntimeState,
  setupCapabilitiesScrollTrigger,
  type DrumRuntimeState,
} from "./drumScrollTrigger";

/** Manages GSAP ScrollTrigger pinning, 3D cylinder pose updates, and keyboard/click selection. */
export function useCapabilitiesScroll(itemsCount: number) {
  const [activeIndex, setActiveIndex] = useState(0);

  const pinRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const runtimeRef = useRef<DrumRuntimeState | null>(null);

  const getRuntime = useCallback(() => {
    if (runtimeRef.current === null) {
      runtimeRef.current = createDrumRuntimeState();
    }
    return runtimeRef.current;
  }, []);

  const applyDrumPose = useCallback(
    (floatIndex: number) => {
      const runtime = getRuntime();
      const clamped = Math.max(0, Math.min(itemsCount - 1, floatIndex));

      syncDrumItemPoses(
        itemRefs.current,
        itemsCount,
        clamped,
        runtime.radius,
        runtime.poseCache,
      );

      const closingEl = closingRef.current;
      if (closingEl) {
        const closingReveal = computeClosingReveal(clamped, itemsCount);
        if (closingReveal !== runtime.lastClosingReveal) {
          runtime.lastClosingReveal = closingReveal;
          applyStageOverlay(
            closingEl,
            closingReveal,
            runtime.closingTravel,
            runtime.stageFadeOnly,
            CLOSING_POINTER_THRESHOLD,
          );
        }
      }

      const nearest = Math.round(clamped);
      if (nearest !== runtime.activeIndex) {
        syncActiveItemA11y(itemRefs.current, runtime.activeIndex, nearest);
        runtime.activeIndex = nearest;
        setActiveIndex(nearest);
      }
    },
    [getRuntime, itemsCount],
  );

  const initScrollTrigger = useCallback(
    async (isCancelled: () => boolean) => {
      const pinEl = pinRef.current;
      if (!pinEl || itemsCount < 2 || window.matchMedia(MQ.reduce).matches) {
        markPinStageReady("capabilities");
        return;
      }

      const { gsap, ScrollTrigger } = await loadScrollTrigger();
      if (isCancelled()) return;

      const runtime = getRuntime();
      runtime.gsap = gsap;
      const teardownScrollTrigger = setupCapabilitiesScrollTrigger({
        gsap,
        ScrollTrigger,
        pinEl,
        closingRef,
        itemsCount,
        runtime,
        applyDrumPose,
      });
      markPinStageReady("capabilities");

      return () => {
        teardownScrollTrigger();
        runtime.gsap = null;
      };
    },
    [applyDrumPose, getRuntime, itemsCount],
  );

  useIdleEffect(initScrollTrigger, { fallbackMs: 140, respectReducedMotion: false });

  const selectIndex = useCallback(
    (targetIndex: number) => {
      const runtime = getRuntime();
      const clamped = Math.max(0, Math.min(itemsCount - 1, targetIndex));
      const st = runtime.scrollTrigger;

      if (runtime.isPinnedMode && st) {
        const progress = clamped / (itemsCount - 1);
        const targetY = st.start + (st.end - st.start) * progress;
        scrollToY(targetY, 0.7);
        return;
      }

      runtime.stageFadeOnly = !window.matchMedia(MQ.desktop).matches;
      const gsap = runtime.gsap;
      if (gsap && !window.matchMedia(MQ.reduce).matches) {
        gsap.to(runtime.proxy, {
          value: clamped,
          duration: 0.52,
          ease: "power3.out",
          overwrite: true,
          onUpdate: () => applyDrumPose(runtime.proxy.value),
        });
      } else {
        runtime.proxy.value = clamped;
        applyDrumPose(clamped);
      }
    },
    [applyDrumPose, getRuntime, itemsCount],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      const current = getRuntime().activeIndex;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        selectIndex(current + 1);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        selectIndex(current - 1);
      }
    },
    [getRuntime, selectIndex],
  );

  return {
    activeIndex,
    pinRef,
    closingRef,
    itemRefs,
    selectIndex,
    handleKeyDown,
  };
}
