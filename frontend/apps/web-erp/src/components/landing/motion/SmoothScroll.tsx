"use client";

import { useCallback } from "react";
import { isIntroActiveInDom, loadScrollTrigger } from "./load-gsap";
import { registerScrollEngine, resolveArchitectureScrollY } from "./scroll-control";
import { HEADER_OFFSET, MQ } from "./tokens";
import { useIdleEffect } from "./use-idle-effect";

const TRACKPAD_LERP = 0.24;
const MOUSE_WHEEL_LERP = 0.15;

type LegacyWheelEvent = WheelEvent & { wheelDeltaY?: number };
type GsapInstance = Awaited<ReturnType<typeof loadScrollTrigger>>["gsap"];
type LenisInstance = InstanceType<typeof import("lenis").default>;

function createWheelLerpUpdater(lenis: LenisInstance) {
  let lastWheelAt = 0;

  return ({ event }: { event: Event }) => {
    if (event instanceof WheelEvent) {
      const we = event as LegacyWheelEvent;
      const now = performance.now();
      const dt = now - lastWheelAt;
      lastWheelAt = now;

      const legacyY = typeof we.wheelDeltaY === "number" ? we.wheelDeltaY : 0;
      const isDiscreteNotch =
        we.deltaMode !== 0 ||
        (we.deltaX === 0 &&
          ((legacyY !== 0 && legacyY % 120 === 0) ||
            (Math.abs(we.deltaY) >= 48 && dt >= 30)));

      lenis.options.lerp = isDiscreteNotch ? MOUSE_WHEEL_LERP : TRACKPAD_LERP;
    }
    return true;
  };
}

function createLenisTicker(
  lenis: LenisInstance,
  gsap: GsapInstance,
  isCancelled: () => boolean,
) {
  let ticking = false;
  let idleFrames = 0;

  const stopTick = () => {
    if (!ticking) return;
    ticking = false;
    gsap.ticker.remove(tick);
  };

  function tick() {
    const now = performance.now();
    if (now < lenis.time) {
      lenis.time = now;
    } else if (now - lenis.time > 34) {
      lenis.time = now - 34;
    }
    lenis.raf(now);
    if (lenis.isScrolling === "smooth") {
      idleFrames = 0;
    } else {
      idleFrames += 1;
      if (idleFrames >= 4) {
        stopTick();
      }
    }
  }

  const startTick = () => {
    idleFrames = 0;
    if (ticking || isCancelled()) return;
    ticking = true;
    // Seed Lenis with high-res performance.now() so waking GSAP's sleeping ticker never injects a 33ms lag-clamp jump on Frame 1.
    lenis.time = performance.now();
    // Prioritize = true so Lenis + ScrollTrigger.update() run BEFORE GSAP scrub tweens & Three.js render in the single rAF tick.
    gsap.ticker.add(tick, false, true);
  };

  return { startTick, stopTick };
}

/**
 * PRD 11 §4.2 — Lenis smooth scroll, lazily initialized after hydration/idle
 * so Lenis + GSAP do not block initial TTI/TBT on landing page load.
 */
export function SmoothScroll() {
  const init = useCallback(async (isCancelled: () => boolean) => {
    // Keep touch-primary mobile devices on pure native scrolling without non-passive touch listeners.
    if (window.matchMedia(MQ.touch).matches) return;

    const [{ default: Lenis }, { gsap, ScrollTrigger }] = await Promise.all([
      import("lenis"),
      loadScrollTrigger(),
    ]);
    if (isCancelled()) return;

    let virtualScrollHandler: ((data: { event: Event }) => boolean) | null = null;

    const lenis = new Lenis({
      autoRaf: false,
      lerp: TRACKPAD_LERP,
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.0,
      syncTouch: false,
      stopInertiaOnNavigate: true,
      anchors: { offset: HEADER_OFFSET, duration: 0.85 },
      virtualScroll: (data) => (virtualScrollHandler ? virtualScrollHandler(data) : true),
    });

    virtualScrollHandler = createWheelLerpUpdater(lenis);

    const { startTick, stopTick } = createLenisTicker(lenis, gsap, isCancelled);

    const origScrollTo = lenis.scrollTo.bind(lenis);
    lenis.scrollTo = ((...args: Parameters<typeof origScrollTo>) => {
      startTick();
      const [target, options] = args;
      const archEndY = resolveArchitectureScrollY(target);
      if (archEndY !== null) {
        return origScrollTo(archEndY, { ...options, offset: 0 });
      }
      return origScrollTo(...args);
    }) as typeof lenis.scrollTo;

    registerScrollEngine(lenis);

    const handleScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on("scroll", handleScroll);
    if (!isIntroActiveInDom()) {
      gsap.ticker.lagSmoothing(0);
    }

    return () => {
      stopTick();
      lenis.off("scroll", handleScroll);
      lenis.destroy();
      registerScrollEngine(null);
    };
  }, []);

  useIdleEffect(init, { fallbackMs: 120 });

  return null;
}
