"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { loadScrollTrigger } from "../motion/load-gsap";
import { scrollToY } from "../motion/scroll-control";
import { MQ } from "../motion/tokens";
import { CLOSING_ENTER_CLAMPED, DESKTOP_RADIUS } from "./cylinderMath";
import {
  applyStageOverlay,
  syncActiveItemA11y,
  syncDrumItemPoses,
  type PoseCacheEntry,
} from "./drumDom";
import { setupCapabilitiesScrollTrigger } from "./drumScrollTrigger";

/** Manages GSAP ScrollTrigger pinning, 3D cylinder pose updates, and keyboard/click selection. */
export function useCapabilitiesScroll(itemsCount: number) {
  const [activeIndex, setActiveIndex] = useState(0);

  const pinRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndexRef = useRef(0);
  const radiusRef = useRef(DESKTOP_RADIUS);
  const closingTravelRef = useRef(380);
  const lastClosingRevealRef = useRef(-1);
  const proxyRef = useRef({ value: 0 });
  const poseCacheRef = useRef<PoseCacheEntry[]>([]);

  // Late-bound GSAP & ScrollTrigger references (loaded on idle)
  const gsapRef = useRef<typeof import("gsap").gsap | null>(null);
  const stRef = useRef<import("gsap/ScrollTrigger").ScrollTrigger | null>(null);
  const isPinnedModeRef = useRef(false);
  const stageFadeOnlyRef = useRef(false);

  const applyDrumPose = useCallback(
    (floatIndex: number) => {
      const clamped = Math.max(0, Math.min(itemsCount - 1, floatIndex));

      syncDrumItemPoses(
        itemRefs.current,
        itemsCount,
        clamped,
        radiusRef.current,
        poseCacheRef.current,
      );

      const fadeOnly = stageFadeOnlyRef.current;

      const closingEl = closingRef.current;
      if (closingEl) {
        const endStart = Math.max(0, itemsCount - 1 - CLOSING_ENTER_CLAMPED);
        const closingReveal =
          itemsCount > 1
            ? Math.max(0, Math.min(1, (clamped - endStart) / CLOSING_ENTER_CLAMPED))
            : 1;
        if (closingReveal !== lastClosingRevealRef.current) {
          lastClosingRevealRef.current = closingReveal;
          applyStageOverlay(
            closingEl,
            closingReveal,
            closingTravelRef.current,
            fadeOnly,
            0.65,
          );
        }
      }

      const nearest = Math.round(clamped);
      if (nearest !== activeIndexRef.current) {
        syncActiveItemA11y(itemRefs.current, activeIndexRef.current, nearest);
        activeIndexRef.current = nearest;
        setActiveIndex(nearest);
      }
    },
    [itemsCount],
  );

  useEffect(() => {
    const pinEl = pinRef.current;
    if (!pinEl || itemsCount < 2) return;
    if (window.matchMedia(MQ.reduce).matches) return;

    let cancelled = false;
    let teardownScrollTrigger: (() => void) | undefined;

    const init = async () => {
      const { gsap, ScrollTrigger } = await loadScrollTrigger();
      if (cancelled) return;

      gsapRef.current = gsap;
      teardownScrollTrigger = setupCapabilitiesScrollTrigger({
        gsap,
        ScrollTrigger,
        pinEl,
        itemsCount,
        closingRef,
        radiusRef,
        closingTravelRef,
        lastClosingRevealRef,
        proxyRef,
        poseCacheRef,
        stRef,
        isPinnedModeRef,
        stageFadeOnlyRef,
        applyDrumPose,
      });
    };

    const scheduleIdle =
      window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 140));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const idleId = scheduleIdle(() => {
      void init();
    });

    return () => {
      cancelled = true;
      cancelIdle(idleId);
      teardownScrollTrigger?.();
      gsapRef.current = null;
    };
  }, [applyDrumPose, itemsCount]);

  const selectIndex = useCallback(
    (targetIndex: number) => {
      const clamped = Math.max(0, Math.min(itemsCount - 1, targetIndex));
      const st = stRef.current;

      if (isPinnedModeRef.current && st) {
        const progress = clamped / (itemsCount - 1);
        const targetY = st.start + (st.end - st.start) * progress;
        scrollToY(targetY, 0.7);
        return;
      }

      stageFadeOnlyRef.current = !window.matchMedia(MQ.desktop).matches;
      const gsap = gsapRef.current;
      if (gsap && !window.matchMedia(MQ.reduce).matches) {
        gsap.to(proxyRef.current, {
          value: clamped,
          duration: 0.52,
          ease: "power3.out",
          overwrite: true,
          onUpdate: () => applyDrumPose(proxyRef.current.value),
        });
      } else {
        proxyRef.current.value = clamped;
        applyDrumPose(clamped);
      }
    },
    [applyDrumPose, itemsCount],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        selectIndex(activeIndexRef.current + 1);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        selectIndex(activeIndexRef.current - 1);
      }
    },
    [selectIndex],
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
