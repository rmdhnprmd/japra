import type { RefObject } from "react";
import { scheduleScrollTriggerRefresh } from "../motion/load-gsap";
import { MQ } from "../motion/tokens";
import {
  DESKTOP_RADIUS,
  MOBILE_RADIUS,
  PIN_CENTER_OFFSET,
  PIN_TALL_MARGIN,
  PIN_TOP_OFFSET,
  TABLET_RADIUS,
} from "./cylinderMath";
import { measureClosingTravel, type PoseCacheEntry } from "./drumDom";

type SetupCapabilitiesScrollParams = {
  gsap: typeof import("gsap").gsap;
  ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger;
  pinEl: HTMLDivElement;
  itemsCount: number;
  closingRef: RefObject<HTMLDivElement | null>;
  radiusRef: RefObject<number>;
  closingTravelRef: RefObject<number>;
  lastClosingRevealRef: RefObject<number>;
  proxyRef: RefObject<{ value: number }>;
  poseCacheRef: RefObject<PoseCacheEntry[]>;
  stRef: RefObject<import("gsap/ScrollTrigger").ScrollTrigger | null>;
  isPinnedModeRef: RefObject<boolean>;
  stageFadeOnlyRef: RefObject<boolean>;
  applyDrumPose: (floatIndex: number) => void;
};

/** Configures responsive GSAP MatchMedia pinning and ScrollTrigger scrub for the 3D drum. */
export function setupCapabilitiesScrollTrigger({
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
}: SetupCapabilitiesScrollParams): () => void {
  const mm = gsap.matchMedia();
  const isTouchDevice = window.matchMedia(MQ.touch).matches;

  const setupPinnedDrum = (
    radius: number,
    scrollMultiplier: number,
    fadeOnly = false,
    allowSnap = true,
  ) => {
    radiusRef.current = radius;
    isPinnedModeRef.current = true;
    stageFadeOnlyRef.current = fadeOnly;
    poseCacheRef.current = [];

    const refreshStageMetrics = () => {
      lastClosingRevealRef.current = -1;

      if (!fadeOnly) {
        const closingTravel = measureClosingTravel(pinEl, closingRef.current);
        if (closingTravel !== null) closingTravelRef.current = closingTravel;
      }

      applyDrumPose(proxyRef.current.value);
    };

    refreshStageMetrics();

    const enableSnap = allowSnap && !isTouchDevice;

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: pinEl,
        start: () => {
          const vh = window.innerHeight;
          if (pinEl.offsetHeight > vh - PIN_TALL_MARGIN) {
            return `top top+=${PIN_TOP_OFFSET}`;
          }
          return `center center+=${PIN_CENTER_OFFSET}`;
        },
        end: () => `+=${Math.round(window.innerHeight * scrollMultiplier)}`,
        pin: true,
        pinSpacing: true,
        anticipatePin: 1,
        scrub: isTouchDevice || !allowSnap ? 0.14 : 0.24,
        onRefresh: refreshStageMetrics,
        ...(enableSnap
          ? {
              snap: {
                snapTo: 1 / (itemsCount - 1),
                duration: { min: 0.15, max: 0.32 },
                delay: 0.22,
                ease: "power2.out",
                inertia: false,
                directional: false,
              },
            }
          : {}),
        // Runs after HeroScrollAnimator (2) and before ArchitectureAnimator (1)
        refreshPriority: 1.5,
      },
    });

    stRef.current = tl.scrollTrigger ?? null;

    tl.fromTo(
      proxyRef.current,
      { value: 0 },
      {
        value: itemsCount - 1,
        ease: "none",
        duration: 1,
        onUpdate: () => applyDrumPose(proxyRef.current.value),
      },
    );

    return () => {
      stRef.current = null;
      isPinnedModeRef.current = false;
      stageFadeOnlyRef.current = false;
      lastClosingRevealRef.current = -1;
      poseCacheRef.current = [];
    };
  };

  /* ---- Desktop (>= 1024px) ---- */
  mm.add(`${MQ.motion} and ${MQ.desktop}`, () => setupPinnedDrum(DESKTOP_RADIUS, 1.45));

  /* ---- Tablet (640px .. 1023px) ---- */
  mm.add(`${MQ.motion} and ${MQ.tablet}`, () => setupPinnedDrum(TABLET_RADIUS, 1.25, true));

  /* ---- Mobile (< 640px) ---- */
  mm.add(`${MQ.motion} and ${MQ.mobile}`, () =>
    setupPinnedDrum(MOBILE_RADIUS, 1.2, true, false),
  );

  scheduleScrollTriggerRefresh(ScrollTrigger);

  return () => {
    mm.revert();
    stRef.current = null;
    isPinnedModeRef.current = false;
  };
}

