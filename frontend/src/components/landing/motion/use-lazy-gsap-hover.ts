"use client";

import { useEffect, useRef, type RefObject } from "react";
import { loadGsap } from "./load-gsap";
import { MQ } from "./tokens";

export type GsapInstance = typeof import("gsap")["gsap"];

type UseLazyGsapHoverOptions = {
  buildTimeline: (gsap: GsapInstance) => gsap.core.Timeline | null;
  scopeRef?: RefObject<HTMLElement | null>;
  disabled?: boolean;
  reverseTimeScale?: number;
  disabledReverseTimeScale?: number;
  resetKey?: string | number;
};

/**
 * Shared lazy-loaded GSAP hover/focus timeline controller.
 * Stores timeline handles in refs for zero re-renders on interaction, respects
 * `prefers-reduced-motion`, and reverts its GSAP context on unmount.
 */
export function useLazyGsapHover({
  buildTimeline,
  scopeRef,
  disabled = false,
  reverseTimeScale = 1,
  disabledReverseTimeScale = 1.2,
  resetKey,
}: UseLazyGsapHoverOptions) {
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const ctxRef = useRef<gsap.Context | null>(null);
  const initializingRef = useRef(false);
  const unmountedRef = useRef(false);
  const activeRef = useRef(false);
  const disabledRef = useRef(disabled);
  const reducedMotionRef = useRef(false);

  const buildTimelineRef = useRef(buildTimeline);

  useEffect(() => {
    buildTimelineRef.current = buildTimeline;
  }, [buildTimeline]);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      activeRef.current = false;
      tlRef.current?.timeScale(disabledReverseTimeScale).reverse();
    }
  }, [disabled, disabledReverseTimeScale]);

  useEffect(() => {
    unmountedRef.current = false;
    reducedMotionRef.current = window.matchMedia(MQ.reduce).matches;

    return () => {
      unmountedRef.current = true;
      initializingRef.current = false;
      tlRef.current = null;
      ctxRef.current?.revert();
      ctxRef.current = null;
    };
  }, [resetKey]);

  const ensureTimeline = () => {
    if (tlRef.current || initializingRef.current || reducedMotionRef.current) return;

    initializingRef.current = true;

    void loadGsap()
      .then(({ gsap }) => {
        if (unmountedRef.current) return;

        let created: gsap.core.Timeline | null = null;
        const ctx = gsap.context(() => {
          created = buildTimelineRef.current(gsap);
        }, scopeRef?.current ?? undefined);

        const timeline = created as gsap.core.Timeline | null;
        if (!timeline) {
          ctx.revert();
          initializingRef.current = false;
          return;
        }

        ctxRef.current = ctx;
        tlRef.current = timeline;
        initializingRef.current = false;

        if (activeRef.current && !disabledRef.current) {
          timeline.timeScale(1).play();
        }
      })
      .catch(() => {
        initializingRef.current = false;
      });
  };

  const activate = () => {
    if (disabledRef.current) return;
    activeRef.current = true;
    if (reducedMotionRef.current) return;
    if (tlRef.current) {
      tlRef.current.timeScale(1).play();
      return;
    }
    ensureTimeline();
  };

  const deactivate = () => {
    activeRef.current = false;
    if (reducedMotionRef.current) return;
    tlRef.current?.timeScale(reverseTimeScale).reverse();
  };

  return { activate, deactivate };
}
