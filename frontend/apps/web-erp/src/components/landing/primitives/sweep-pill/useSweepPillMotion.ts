"use client";

import { useCallback, useRef } from "react";
import { useLazyGsapHover } from "../../motion/use-lazy-gsap-hover";
import { assignCharTilt, buildSweepPillTimeline } from "./sweep-pill.timeline";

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

      return buildSweepPillTimeline(gsap, {
        badgeBg,
        arrowBox,
        arrowOut,
        arrowIn,
        pill,
      });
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

