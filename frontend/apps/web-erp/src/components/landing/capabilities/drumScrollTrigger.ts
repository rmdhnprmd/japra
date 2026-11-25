import type { RefObject } from "react";
import { scheduleScrollTriggerRefresh } from "../motion/load-gsap";
import { MQ } from "../motion/tokens";
import { getStableViewportHeight } from "../motion/viewport";
import {
  DEFAULT_CLOSING_TRAVEL,
  DESKTOP_RADIUS,
  MOBILE_RADIUS,
  PIN_CENTER_OFFSET,
  PIN_TOP_OFFSET,
  TABLET_RADIUS,
  isTallPin,
} from "./cylinderMath";
import { measureClosingTravel, type PoseCacheEntry } from "./drumDom";

export type DrumRuntimeState = {
  activeIndex: number;
  radius: number;
  closingTravel: number;
  lastClosingReveal: number;
  proxy: { value: number };
  poseCache: PoseCacheEntry[];
  gsap: typeof import("gsap").gsap | null;
  scrollTrigger: import("gsap/ScrollTrigger").ScrollTrigger | null;
  isPinnedMode: boolean;
  stageFadeOnly: boolean;
};

export function createDrumRuntimeState(): DrumRuntimeState {
  return {
    activeIndex: 0,
    radius: DESKTOP_RADIUS,
    closingTravel: DEFAULT_CLOSING_TRAVEL,
    lastClosingReveal: -1,
    proxy: { value: 0 },
    poseCache: [],
    gsap: null,
    scrollTrigger: null,
    isPinnedMode: false,
    stageFadeOnly: false,
  };
}

type SetupCapabilitiesScrollParams = {
  gsap: typeof import("gsap").gsap;
  ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger;
  pinEl: HTMLDivElement;
  closingRef: RefObject<HTMLDivElement | null>;
  itemsCount: number;
  runtime: DrumRuntimeState;
  applyDrumPose: (floatIndex: number) => void;
};

/** Configures responsive GSAP MatchMedia pinning and ScrollTrigger scrub for the 3D drum. */
export function setupCapabilitiesScrollTrigger({
  gsap,
  ScrollTrigger,
  pinEl,
  closingRef,
  itemsCount,
  runtime,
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
    runtime.radius = radius;
    runtime.isPinnedMode = true;
    runtime.stageFadeOnly = fadeOnly;
    runtime.poseCache = [];

    const refreshStageMetrics = () => {
      runtime.lastClosingReveal = -1;

      if (!fadeOnly) {
        const closingTravel = measureClosingTravel(pinEl, closingRef.current);
        if (closingTravel !== null) runtime.closingTravel = closingTravel;
      }

      applyDrumPose(runtime.proxy.value);
    };

    refreshStageMetrics();

    const enableSnap = allowSnap && !isTouchDevice;

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: pinEl,
        start: () => {
          const vh = getStableViewportHeight();
          return isTallPin(pinEl.offsetHeight, vh)
            ? `top top+=${PIN_TOP_OFFSET}`
            : `center center+=${PIN_CENTER_OFFSET}`;
        },
        end: () => `+=${Math.round(getStableViewportHeight() * scrollMultiplier)}`,
        pin: true,
        pinSpacing: true,
        anticipatePin: 1,
        // Lenis already smooths pointer scrolling; keep touch devices smoothed locally.
        scrub: isTouchDevice ? 0.14 : true,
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

    runtime.scrollTrigger = tl.scrollTrigger ?? null;

    tl.fromTo(
      runtime.proxy,
      { value: 0 },
      {
        value: itemsCount - 1,
        ease: "none",
        duration: 1,
        onUpdate: () => applyDrumPose(runtime.proxy.value),
      },
    );

    return () => {
      runtime.scrollTrigger = null;
      runtime.isPinnedMode = false;
      runtime.stageFadeOnly = false;
      runtime.lastClosingReveal = -1;
      runtime.poseCache = [];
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
    runtime.scrollTrigger = null;
    runtime.isPinnedMode = false;
  };
}

