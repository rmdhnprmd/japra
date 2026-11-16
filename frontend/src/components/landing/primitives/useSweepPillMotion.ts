"use client";

import { useCallback, useRef } from "react";
import { EASE } from "../motion/tokens";
import { useLazyGsapHover } from "../motion/use-lazy-gsap-hover";
import { OVAL_TILT_DEG } from "./sweep-pill-cta.config";

/**
 * Builds and manages the Loopsii-inspired GSAP hover/focus choreography for
 * SweepPillCta without triggering React re-renders on interaction.
 */
export function useSweepPillMotion(isDisabled: boolean) {
  const rootRef = useRef<HTMLElement | null>(null);
  const badgeBgRef = useRef<HTMLSpanElement>(null);
  const arrowBoxRef = useRef<HTMLSpanElement>(null);
  const arrowOutRef = useRef<HTMLSpanElement>(null);
  const arrowInRef = useRef<HTMLSpanElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  const setRootRef = useCallback((el: HTMLElement | null) => {
    rootRef.current = el;
  }, []);

  const { activate, deactivate } = useLazyGsapHover({
    scopeRef: rootRef,
    disabled: isDisabled,
    reverseTimeScale: 1.1,
    disabledReverseTimeScale: 1.2,
    buildTimeline: (gsap) => {
      const root = rootRef.current;
      const badgeBg = badgeBgRef.current;
      const arrowBox = arrowBoxRef.current;
      const arrowOut = arrowOutRef.current;
      const arrowIn = arrowInRef.current;
      const pill = pillRef.current;
      if (!root || !badgeBg || !arrowBox || !arrowOut || !arrowIn || !pill) {
        return null;
      }

      const circleSweeps = gsap.utils.toArray<HTMLElement>("[data-circle-sweep]", badgeBg);
      const pillSweeps = gsap.utils.toArray<HTMLElement>("[data-pill-sweep]", pill);

      gsap.set(circleSweeps, { skewX: OVAL_TILT_DEG, xPercent: -120, opacity: 1 });
      gsap.set(pillSweeps, { skewX: OVAL_TILT_DEG, xPercent: -115, opacity: 1 });
      gsap.set(arrowIn, { x: -14, y: 14, opacity: 0 });

      const tl = gsap.timeline({
        paused: true,
        defaults: { overwrite: "auto" },
      });

      // 1. Circle morphs into tilted oval and shifts slightly right to kiss the pill.
      tl.to(
        badgeBg,
        {
          scaleX: 0.78,
          scaleY: 1.04,
          rotate: OVAL_TILT_DEG,
          x: 2.5,
          duration: 0.48,
          ease: "back.out(1.7)",
        },
        0,
      )
        .to(arrowBox, { x: 2.5, duration: 0.42, ease: EASE.out }, 0)
        // 2. Diagonal sweep begins inside the left badge...
        .to(
          circleSweeps,
          { xPercent: 0, duration: 0.36, stagger: 0.04, ease: EASE.out },
          0,
        )
        // 3. ...and flows continuously across the label pill in staggered angled bands.
        .to(
          pillSweeps,
          { xPercent: 0, duration: 0.46, stagger: 0.055, ease: EASE.out },
          0.05,
        )
        // 4. Crisp 45-degree arrow shoot-through while keeping vector geometry undistorted.
        .to(arrowOut, { x: 14, y: -14, opacity: 0, duration: 0.2, ease: "power2.in" }, 0.02)
        .to(arrowIn, { x: 0, y: 0, opacity: 1, duration: 0.28, ease: EASE.out }, 0.14);

      return tl;
    },
  });

  return {
    setRootRef,
    refs: {
      badgeBgRef,
      arrowBoxRef,
      arrowOutRef,
      arrowInRef,
      pillRef,
    },
    handlers: {
      onMouseEnter: activate,
      onMouseLeave: deactivate,
      onFocus: activate,
      onBlur: deactivate,
    },
  };
}

