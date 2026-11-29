"use client";

import { useLayoutEffect, type RefObject } from "react";
import { BRIDGE_TIMING } from "../components/landing/content/bridgeContent";
import {
  setHeroBridgeProgress,
  setHeroMorphProgress,
} from "../components/landing/hero/core/state/bridgeProgressStore";
import { buildBridgeTimeline } from "../components/landing/motion/bridgeTimeline";
import {
  loadScrollTrigger,
  scheduleScrollTriggerRefresh,
} from "../components/landing/motion/load-gsap";
import { markPinStageReady } from "../components/landing/motion/scroll-restoration";
import { MQ } from "../components/landing/motion/tokens";
import { createViewportResizeFilter } from "../components/landing/motion/viewport";

export type UseBridgeScrollRefs = {
  sectionRef: RefObject<HTMLElement | null>;
  frameRef: RefObject<HTMLDivElement | null>;
  lineOverlayRef: RefObject<SVGSVGElement | null>;
  leftLabelRef: RefObject<HTMLParagraphElement | null>;
  rightLabelRef: RefObject<HTMLParagraphElement | null>;
  headlineRef: RefObject<HTMLHeadingElement | null>;
};

/**
 * Mounts and cleans up the pinned GSAP ScrollTrigger timeline for the Hero -> Bridge transition.
 * Uses `useLayoutEffect` + `gsap.context()` + `gsap.matchMedia()` so HMR and route transitions
 * never leak ScrollTrigger instances or duplicate pins.
 */
export function useBridgeScroll(refs: UseBridgeScrollRefs) {
  useLayoutEffect(() => {
    const bridgeSectionEl = refs.sectionRef.current;
    const frameEl = refs.frameRef.current;
    if (!bridgeSectionEl || !frameEl || window.matchMedia(MQ.reduce).matches) {
      markPinStageReady("bridge");
      return;
    }

    const pinEl = bridgeSectionEl.closest<HTMLElement>("[data-bridge-pin]");
    const curtainEl = bridgeSectionEl.closest<HTMLElement>("[data-bridge-curtain]");
    const curtainInnerEl = curtainEl?.querySelector<HTMLElement>("[data-bridge-curtain-inner]") ?? null;
    if (!pinEl || !curtainEl) {
      markPinStageReady("bridge");
      return;
    }

    let cancelled = false;
    let ctx: gsap.Context | undefined;
    let mm: gsap.MatchMedia | undefined;
    let stInstance: typeof import("gsap/ScrollTrigger").ScrollTrigger | null = null;
    let layoutRo: ResizeObserver | undefined;

    const refreshBridgeScroll = (debounceMs = 100) => {
      if (!cancelled && stInstance) {
        scheduleScrollTriggerRefresh(stInstance, debounceMs);
      }
    };

    const onWebGlReady = () => {
      refreshBridgeScroll(40);
    };

    const shouldHandleResize = createViewportResizeFilter();
    const onWindowResize = () => {
      // Ignore mobile browser URL-bar height changes (matches ScrollTrigger ignoreMobileResize)
      // so fast bottom-to-top touch flings do not trigger mid-scroll pin refreshes.
      if (shouldHandleResize()) {
        refreshBridgeScroll(120);
      }
    };

    const init = async () => {
      const { gsap, ScrollTrigger } = await loadScrollTrigger();
      if (cancelled) return;
      stInstance = ScrollTrigger;

      ctx = gsap.context(() => {
        mm = gsap.matchMedia();

        const mobileBp = BRIDGE_TIMING.mobileBreakpointPx;
        const desktopMq = `${MQ.motion} and (min-width: ${mobileBp}px)`;
        const mobileMq = `${MQ.motion} and (max-width: ${mobileBp - 1}px)`;

        const mountForViewport = (isMobile: boolean) => {
          document.documentElement.setAttribute("data-bridge-pinned", "true");
          const heroEl = pinEl.querySelector<HTMLElement>("#hero-section");
          const heroContentEl = heroEl?.querySelector<HTMLElement>(".bp-container") ?? null;

          const tl = buildBridgeTimeline(
            gsap,
            ScrollTrigger,
            {
              pinEl,
              curtainEl,
              curtainInnerEl,
              bridgeSectionEl,
              frameEl,
              lineOverlayEl: refs.lineOverlayRef.current,
              leftLabelEl: refs.leftLabelRef.current,
              rightLabelEl: refs.rightLabelRef.current,
              headlineEl: refs.headlineRef.current,
            },
            isMobile,
          );

          // Mobile browsers (especially Android Chrome) can coalesce the final scroll event
          // of a high-velocity bottom-to-top fling at `scrollY = 0`. Force a ScrollTrigger sync
          // when scroll settles at the top so Hero/Bridge is guaranteed visible across Chrome & iOS Safari.
          const syncAtTopOnScrollEnd = () => {
            if (window.scrollY > 2) return;
            const st = tl.scrollTrigger;
            if (!st) return;
            st.update();
            if (tl.progress() > 0.002) {
              tl.progress(0);
            }
            if (curtainEl.style.opacity === "0") {
              curtainEl.style.opacity = "";
              curtainEl.style.pointerEvents = "";
            }
            if (Number(gsap.getProperty(curtainEl, "yPercent")) !== 0) {
              gsap.set(curtainEl, { yPercent: 0 });
            }
            if (curtainInnerEl && Number(gsap.getProperty(curtainInnerEl, "yPercent")) !== 0) {
              gsap.set(curtainInnerEl, { yPercent: 0 });
            }
          };
          window.addEventListener("scrollend", syncAtTopOnScrollEnd, { passive: true });
          ScrollTrigger.addEventListener("scrollEnd", syncAtTopOnScrollEnd);

          return () => {
            window.removeEventListener("scrollend", syncAtTopOnScrollEnd);
            ScrollTrigger.removeEventListener("scrollEnd", syncAtTopOnScrollEnd);
            document.documentElement.removeAttribute("data-bridge-pinned");
            frameEl.removeAttribute("data-frame-anim");
            frameEl.removeAttribute("data-frame-owner");
            heroEl?.removeAttribute("data-hero-svg-lines");
            heroEl?.removeAttribute("data-hero-text-exiting");
            if (heroContentEl) {
              heroContentEl.style.pointerEvents = "";
              heroContentEl.style.visibility = "";
            }
            if (refs.lineOverlayRef.current) {
              refs.lineOverlayRef.current.style.visibility = "";
            }
            refs.leftLabelRef.current?.removeAttribute("data-label-anim");
            refs.rightLabelRef.current?.removeAttribute("data-label-anim");
            refs.headlineRef.current?.removeAttribute("data-headline-anim");
            refs.headlineRef.current?.removeAttribute("data-chars-anim");
            curtainEl.removeAttribute("data-curtain-anim");
            curtainEl.style.opacity = "";
            curtainEl.style.pointerEvents = "";
            curtainEl.style.visibility = "";
            bridgeSectionEl.style.visibility = "";
            setHeroBridgeProgress(0);
            setHeroMorphProgress(0);
          };
        };

        mm.add(desktopMq, () => mountForViewport(false));
        mm.add(mobileMq, () => mountForViewport(true));
      }, pinEl);

      if (refs.headlineRef.current) {
        let initialObserve = true;
        layoutRo = new ResizeObserver(() => {
          if (initialObserve) {
            initialObserve = false;
            return;
          }
          refreshBridgeScroll(100);
        });
        layoutRo.observe(refs.headlineRef.current);
      }

      window.addEventListener("resize", onWindowResize, { passive: true });
      window.addEventListener("japra:hero-webgl-ready", onWebGlReady, { once: true });
      markPinStageReady("bridge");
      scheduleScrollTriggerRefresh(ScrollTrigger);
    };

    void init();

    return () => {
      cancelled = true;
      layoutRo?.disconnect();
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("japra:hero-webgl-ready", onWebGlReady);
      mm?.revert();
      ctx?.revert();
      document.documentElement.removeAttribute("data-bridge-pinned");
      setHeroBridgeProgress(0);
      setHeroMorphProgress(0);
    };
  }, [
    refs.frameRef,
    refs.headlineRef,
    refs.leftLabelRef,
    refs.lineOverlayRef,
    refs.rightLabelRef,
    refs.sectionRef,
  ]);
}
