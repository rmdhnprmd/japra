"use client";

import { useCallback } from "react";
import { loadScrollTrigger, scheduleScrollTriggerRefresh } from "./load-gsap";
import { MQ } from "./tokens";
import { useIdleEffect } from "./use-idle-effect";

function setNavToneLight(isLight: boolean) {
  const root = document.documentElement;
  if (isLight) {
    root.setAttribute("data-nav-tone", "light");
  } else {
    root.removeAttribute("data-nav-tone");
  }
}

/**
 * Orchestrates the north.cloud portal entrance/exit zoom transitions,
 * outer backdrop transition (#0b0a14 <-> #121314), and floating header
 * contrast switching while scrolling over the Slate-Silver (#afb8c2) canvas.
 */
export function NorthStageController() {
  const start = useCallback(async (isCancelled: () => boolean) => {
    const portal = document.querySelector<HTMLElement>("[data-north-portal]");
    const frame = document.querySelector<HTMLElement>("[data-north-portal-frame]");
    const region = document.querySelector<HTMLElement>("[data-north-region]");
    const lightZones = Array.from(
      document.querySelectorAll<HTMLElement>("[data-nav-light-zone]"),
    );

    const hasPortal = Boolean(portal && frame && region);
    if (!hasPortal && lightZones.length === 0) return;

    const prefersReduced = window.matchMedia(MQ.reduce).matches;

    if (prefersReduced) {
      const checkLightHeader = () => {
        const targets = hasPortal && portal ? [portal, ...lightZones] : lightZones;
        const anyAtHeader = targets.some((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top <= 64 && rect.bottom >= 64;
        });
        setNavToneLight(anyAtHeader);
      };
      checkLightHeader();
      window.addEventListener("scroll", checkLightHeader, { passive: true });
      window.addEventListener("resize", checkLightHeader, { passive: true });
      return () => {
        window.removeEventListener("scroll", checkLightHeader);
        window.removeEventListener("resize", checkLightHeader);
        setNavToneLight(false);
      };
    }

    const { gsap, ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    const mm = gsap.matchMedia();

    const setupPortal = (desktop: boolean) => {
      if (!portal || !frame || !region) return;
      const enterScale = desktop ? 0.9 : 0.95;
      const enterRadius = desktop ? 28 : 20;
      const exitScale = desktop ? 0.92 : 0.96;
      const exitRadius = desktop ? 28 : 20;

      gsap.fromTo(
        frame,
        { scale: enterScale, borderRadius: enterRadius },
        {
          scale: 1,
          borderRadius: 0,
          ease: "none",
          scrollTrigger: {
            trigger: portal,
            start: "top 92%",
            end: "top 22%",
            scrub: 0.5,
            invalidateOnRefresh: true,
            refreshPriority: 0,
          },
        },
      );

      gsap.fromTo(
        frame,
        { scale: 1, borderRadius: 0 },
        {
          scale: exitScale,
          borderRadius: exitRadius,
          ease: "none",
          immediateRender: false,
          scrollTrigger: {
            trigger: portal,
            start: "bottom 75%",
            end: "bottom 15%",
            scrub: 0.5,
            invalidateOnRefresh: true,
            refreshPriority: 0,
          },
        },
      );
    };

    if (hasPortal) {
      mm.add(`${MQ.motion} and ${MQ.desktop}`, () => setupPortal(true));
      mm.add(`${MQ.motion} and ${MQ.mobileAndTablet}`, () => setupPortal(false));
    }

    const navTargets = hasPortal && portal ? [portal, ...lightZones] : lightZones;
    const navTriggers = navTargets.map((target) =>
      ScrollTrigger.create({
        trigger: target,
        start: "top 64px",
        end: "bottom 64px",
        invalidateOnRefresh: true,
        onEnter: () => setNavToneLight(true),
        onEnterBack: () => setNavToneLight(true),
        onLeave: () => setNavToneLight(false),
        onLeaveBack: () => setNavToneLight(false),
      }),
    );

    scheduleScrollTriggerRefresh(ScrollTrigger);

    return () => {
      navTriggers.forEach((t) => t.kill());
      mm.revert();
      setNavToneLight(false);
    };
  }, []);

  useIdleEffect(start, { fallbackMs: 120, respectReducedMotion: false });

  return null;
}
