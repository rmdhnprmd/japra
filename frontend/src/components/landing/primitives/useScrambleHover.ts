"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { MQ } from "../motion/tokens";

const SCRAMBLE_GLYPHS = "0123456789:;/";
const STEP_INTERVAL_MS = 45;
const RESOLVE_BASE_MS = 140;
const RESOLVE_CHAR_DELAY_MS = 22;

/**
 * Brief `0123456789:;/` timecode glyph scramble on mouse pointer enter,
 * mutating the overlay span directly via ref to avoid React re-renders.
 */
export function useScrambleHover(label: string) {
  const displayRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number | null>(null);

  const stopScramble = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    if (displayRef.current) {
      displayRef.current.textContent = label;
    }
    return () => {
      stopScramble();
    };
  }, [label]);

  const handlePointerEnter = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia(MQ.reduce).matches) return;
    const displayEl = displayRef.current;
    if (!displayEl) return;

    stopScramble();
    const startAt = performance.now();
    const chars = Array.from(label);

    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startAt;
      let done = true;
      let next = "";

      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === " " || elapsed >= RESOLVE_BASE_MS + i * RESOLVE_CHAR_DELAY_MS) {
          next += ch;
        } else {
          done = false;
          next +=
            SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
        }
      }

      displayEl.textContent = next;
      if (done) {
        stopScramble();
        displayEl.textContent = label;
      }
    }, STEP_INTERVAL_MS);
  };

  return { displayRef, handlePointerEnter };
}

