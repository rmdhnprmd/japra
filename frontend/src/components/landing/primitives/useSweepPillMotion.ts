"use client";

import { useCallback, useRef } from "react";
import { EASE } from "../motion/tokens";
import { useLazyGsapHover } from "../motion/use-lazy-gsap-hover";
import { OVAL_TILT_DEG } from "./sweep-pill-cta.config";

const CHAR_TILT_STEPS = [-8, -6, -4, -2, 2, 4, 6, 8] as const;

function assignCharTilt(pill: HTMLElement | null) {
  if (!pill) return;
  const chars = pill.querySelectorAll<HTMLElement>("[data-pill-char]");
  chars.forEach((el) => {
    const deg = CHAR_TILT_STEPS[Math.floor(Math.random() * CHAR_TILT_STEPS.length)];
    el.style.setProperty("--char-deg", `${deg}deg`);
  });
}

/**
 * Builds and manages the Loopsii-inspired GSAP hover/focus choreography for
 * SweepPillCta without triggering React re-renders on interaction.
 */
export function useSweepPillMotion(isDisabled: boolean, labelKey?: string) {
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
    resetKey: labelKey,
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
      const pillChars = gsap.utils.toArray<HTMLElement>("[data-pill-char]", pill);

      // Lock each glyph's computed width before animating weight/scale so neighbors never jitter.
      const charWidths = pillChars.map((el) => {
        el.style.width = "";
        return parseFloat(getComputedStyle(el).width) || 0;
      });
      pillChars.forEach((el, idx) => {
        const width = charWidths[idx];
        if (width > 0) {
          el.style.width = `${width}px`;
        }
      });

      gsap.set(circleSweeps, { skewX: OVAL_TILT_DEG, xPercent: -120, opacity: 1 });
      gsap.set(pillSweeps, { skewX: OVAL_TILT_DEG, xPercent: -115, opacity: 1 });
      gsap.set(arrowIn, { x: -14, y: 14, opacity: 0 });
      gsap.set(pillChars, { "--char-progress": 0, "--char-enter": 0, "--char-leave": 0 });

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

      // 5. Per-character wave: scale pop, random organic tilt, weight thicken, and color sweep.
      if (pillChars.length > 0) {
        const charStart = 0.06;
        const charStagger = Math.min(0.024, 0.24 / Math.max(1, pillChars.length - 1));

        tl.to(
          pillChars,
          {
            "--char-progress": 1,
            duration: 0.42,
            stagger: charStagger,
            ease: EASE.out,
          },
          charStart,
        );

        pillChars.forEach((el, idx) => {
          const t0 = charStart + idx * charStagger;
          tl.to(el, { "--char-enter": 1, duration: 0.34, ease: "circ.in" }, t0).to(
            el,
            { "--char-leave": 1, duration: 0.24, ease: "circ.in" },
            t0 + 0.22,
          );
        });
      }

      return tl;
    },
  });

  const handleActivate = () => {
    if (isDisabled) return;
    assignCharTilt(pillRef.current);
    activate();
  };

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
      onMouseEnter: handleActivate,
      onMouseLeave: deactivate,
      onFocus: handleActivate,
      onBlur: deactivate,
    },
  };
}

