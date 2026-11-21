"use client";

import { useCallback } from "react";
import { loadScrollTrigger, scheduleScrollTriggerRefresh } from "./load-gsap";
import { bindArchitectureAnchorNavigation } from "./north/archAnchor";
import {
  createNavToneSync,
  mountNavProbeObserver,
  mountZoneNavTone,
  setNavToneLight,
} from "./north/navToneProbe";
import { queryNorthStageDom, resetNorthStageDom } from "./north/northStageDom";
import { setupPxTransition } from "./north/pxTransitions";
import { clearSeamStyles, setupSeamTransition } from "./north/seamTransition";
import { markPinStageReady } from "./scroll-restoration";
import { MQ } from "./tokens";
import { useIdleEffect } from "./use-idle-effect";

/**
 * Orchestrates the pxpush.com-inspired Capabilities -> Modules curtain & wipe
 * transition, the `#modules` -> `#architecture` blueprint seam transition, and
 * floating header contrast switching while scrolling over Slate-Silver (#afb8c2).
 */
export function NorthStageController() {
  const start = useCallback(async (isCancelled: () => boolean) => {
    const dom = queryNorthStageDom();
    const {
      portal,
      frame,
      region,
      curtain,
      curtainBars,
      wipeTargets,
      modulesSection,
      explainerSection,
      seamTargets,
      topFade,
      lightZones,
    } = dom;

    const hasPortal = Boolean(portal && frame && region);
    if (!hasPortal && lightZones.length === 0) {
      markPinStageReady("modules-seam");
      return;
    }

    if (!portal || !frame || !region || window.matchMedia(MQ.reduce).matches) {
      clearSeamStyles(seamTargets);
      markPinStageReady("modules-seam");
      const portalTarget = hasPortal ? (frame ?? portal) : null;
      const targets = portalTarget ? [portalTarget, ...lightZones] : lightZones;
      return mountZoneNavTone(targets);
    }

    const { gsap, ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    const probeTargets = [frame, ...lightZones];
    let syncNavTone = () => {};
    let exitNavUncovered = false;
    const navProbe = mountNavProbeObserver(probeTargets, () => syncNavTone(), curtain);

    let mm: gsap.MatchMedia | undefined;
    let cleanupSeam: (() => void) | undefined;
    const ctx = gsap.context(() => {
      mm = gsap.matchMedia();

      syncNavTone = createNavToneSync({
        frame,
        curtain,
        curtainBars,
        lightZones,
        getScaleY: (bar) => Number(gsap.getProperty(bar, "scaleY")) || 0,
        isCoveringProbe: navProbe.isCovering,
        isCurtainInBand: navProbe.isCurtainInBand,
        isExitUncovered: () => exitNavUncovered,
      });

      cleanupSeam = setupSeamTransition(
        gsap,
        ScrollTrigger,
        seamTargets,
        syncNavTone,
        () => markPinStageReady("modules-seam"),
      );

      mm.add(MQ.motion, () =>
        setupPxTransition(
          gsap,
          ScrollTrigger,
          {
            portal,
            frame,
            curtain,
            curtainBars,
            explainerSection,
            wipeTargets,
            modulesSection,
            topFade,
          },
          syncNavTone,
          (uncovered) => {
            exitNavUncovered = uncovered;
          },
        ),
      );

      syncNavTone();
    });

    const onScrollTriggerRefresh = () => {
      navProbe.refresh();
      syncNavTone();
    };
    ScrollTrigger.addEventListener("refresh", onScrollTriggerRefresh);

    scheduleScrollTriggerRefresh(ScrollTrigger);
    const cleanupArchAnchor = bindArchitectureAnchorNavigation(ScrollTrigger);

    return () => {
      cleanupArchAnchor();
      ScrollTrigger.removeEventListener("refresh", onScrollTriggerRefresh);
      navProbe.cleanup();
      cleanupSeam?.();
      mm?.revert();
      ctx.revert();
      resetNorthStageDom(dom);
      setNavToneLight(false);
    };
  }, []);

  useIdleEffect(start, { fallbackMs: 120, respectReducedMotion: false });

  return null;
}
