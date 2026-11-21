"use client";

import { useEffect, useRef } from "react";
import { MQ } from "../motion/tokens";

/**
 * Observes a heading element and drives `data-word-reveal` ("pending" -> "revealing" -> "settled")
 * once it enters the viewport, respecting reduced-motion preferences.
 */
export function useWordReveal(wordCount: number, staggerMs: number) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    if (window.matchMedia(MQ.reduce).matches) {
      el.removeAttribute("data-word-reveal");
      return;
    }

    const rect = el.getBoundingClientRect();
    const alreadyInView =
      rect.top < window.innerHeight * 0.92 && rect.bottom > 0;
    if (alreadyInView) {
      el.setAttribute("data-word-reveal", "settled");
      return;
    }

    el.setAttribute("data-word-reveal", "pending");

    let settleTimer: number | null = null;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        el.setAttribute("data-word-reveal", "revealing");
        io.disconnect();

        const totalDuration = 650 + Math.max(0, wordCount - 1) * staggerMs + 60;
        settleTimer = window.setTimeout(() => {
          el.setAttribute("data-word-reveal", "settled");
        }, totalDuration);
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
    );

    io.observe(el);

    return () => {
      io.disconnect();
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
    };
  }, [staggerMs, wordCount]);

  return headingRef;
}

