"use client";

import { useEffect } from "react";
import {
  queryHeroTextScrollTargets,
  scheduleHeroTextExit,
} from "../motion/heroTextScroll";
import {
  loadScrollTrigger,
  scheduleScrollTriggerRefresh,
} from "../motion/load-gsap";
import { MQ } from "../motion/tokens";

type HeroScrollConfig = {
  minDistance: number;
  stageOffset: number;
  ctasY: number;
  ctasEndOpacity: number;
};

const DESKTOP_CONFIG: HeroScrollConfig = {
  minDistance: 320,
  stageOffset: 96,
  ctasY: -63,
  ctasEndOpacity: 0.12,
};

const MOBILE_CONFIG: HeroScrollConfig = {
  minDistance: 260,
  stageOffset: 88,
  ctasY: -40,
  ctasEndOpacity: 0.16,
};

function buildHeroScrollTimelines(
  gsap: typeof import("gsap").gsap,
  section: HTMLElement,
  stage: HTMLElement,
  ctas: HTMLElement | null,
  cfg: HeroScrollConfig,
) {
  const getDistance = () =>
    Math.max(cfg.minDistance, Math.round(stage.offsetTop - cfg.stageOffset));

  const textTl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: () => `+=${getDistance()}`,
      scrub: 0.55,
      invalidateOnRefresh: true,
      refreshPriority: 2,
    },
  });

  const textTargets = queryHeroTextScrollTargets(gsap, section);
  scheduleHeroTextExit(textTl, textTargets, { exitDuration: 0.95 });

  if (ctas) {
    textTl
      .fromTo(ctas, { y: 0 }, { y: cfg.ctasY, ease: "none", duration: 1 }, 0)
      .fromTo(
        ctas,
        { opacity: 1 },
        { opacity: cfg.ctasEndOpacity, ease: "power1.in", duration: 0.58 },
        0.37,
      );
  }
}

/**
 * Scroll-driven hero choreography (lazy-loaded on idle via requestIdleCallback):
 * - Each hero text block floats upward smoothly with staggered parallax and soft fade
 *   as it nears the floating glass header.
 *
 * Uses only GPU-composited properties (`transform`, `opacity`) and cleans up via
 * `gsap.matchMedia()` across desktop, mobile, and `prefers-reduced-motion`.
 */
export function HeroScrollAnimator() {
  useEffect(() => {
    const section = document.getElementById("hero-section");
    if (!section) return;
    // When the pinned Hero -> Bridge stage is active, bridgeTimeline owns the Phase 1 Hero exit.
    if (document.querySelector("[data-bridge-pin]")) return;
    if (window.matchMedia(MQ.reduce).matches) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const init = async () => {
      const { gsap, ScrollTrigger } = await loadScrollTrigger();
      if (cancelled) return;

      const stage = section.querySelector<HTMLElement>("[data-hero-stage]");
      if (!stage) return;

      const ctas = section.querySelector<HTMLElement>(
        '[data-hero-float="ctas"]',
      );

      const mm = gsap.matchMedia();

      /* ---- Desktop (>= 1024px) ---- */
      mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
        buildHeroScrollTimelines(gsap, section, stage, ctas, DESKTOP_CONFIG);
      });

      /* ---- Mobile & Tablet (< 1024px) ---- */
      mm.add(`${MQ.motion} and (max-width: 1023px)`, () => {
        buildHeroScrollTimelines(gsap, section, stage, ctas, MOBILE_CONFIG);
      });

      scheduleScrollTriggerRefresh(ScrollTrigger);

      cleanup = () => {
        mm.revert();
      };
    };

    const scheduleIdle =
      window.requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, 120));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const idleId = scheduleIdle(() => {
      void init();
    });

    return () => {
      cancelled = true;
      cancelIdle(idleId);
      cleanup?.();
    };
  }, []);

  return null;
}
