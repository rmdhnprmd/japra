"use client";

import { useRef, type FocusEvent, type RefObject } from "react";
import { EASE } from "../motion/tokens";
import { useLazyGsapHover } from "../motion/use-lazy-gsap-hover";

const ROLL_DURATION_SEC = 0.52;
const ROLL_REVERSE_TIME_SCALE = 1;

export type RollingHoverBindings = {
  topRef: RefObject<HTMLSpanElement | null>;
  bottomRef: RefObject<HTMLSpanElement | null>;
  handlers: {
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onFocus: (e: FocusEvent<HTMLElement>) => void;
    onBlur: () => void;
  };
};

/**
 * GSAP-driven vertical slot-roll hover/focus choreography.
 * Lazily loads GSAP on first hover/focus with zero re-renders on interaction.
 */
export function useRollingHover(): RollingHoverBindings {
  const topRef = useRef<HTMLSpanElement>(null);
  const bottomRef = useRef<HTMLSpanElement>(null);

  const { activate, deactivate } = useLazyGsapHover({
    reverseTimeScale: ROLL_REVERSE_TIME_SCALE,
    buildTimeline: (gsap) => {
      const top = topRef.current;
      const bottom = bottomRef.current;
      if (!top || !bottom) return null;

      gsap.set(top, { yPercent: 0, opacity: 1 });
      gsap.set(bottom, { yPercent: 100, opacity: 0 });

      const tl = gsap.timeline({
        paused: true,
        defaults: {
          duration: ROLL_DURATION_SEC,
          ease: EASE.out,
          overwrite: "auto",
        },
      });

      tl.to(top, { yPercent: -100, opacity: 0 }, 0).to(
        bottom,
        { yPercent: 0, opacity: 1 },
        0,
      );

      return tl;
    },
  });

  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const focusTarget = e.target instanceof Element ? e.target : e.currentTarget;
    if (focusTarget.matches(":focus-visible")) {
      activate();
    }
  };

  return {
    topRef,
    bottomRef,
    handlers: {
      onMouseEnter: activate,
      onMouseLeave: deactivate,
      onFocus,
      onBlur: deactivate,
    },
  };
}

