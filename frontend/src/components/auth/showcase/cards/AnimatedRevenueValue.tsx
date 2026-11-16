"use client";

import { useEffect, useRef } from "react";

const ID_INTEGER_FORMATTER = new Intl.NumberFormat("id-ID");

/**
 * Counts up currency directly on the DOM node via rAF to avoid per-frame React re-renders.
 * Renders the final value in SSR and under `prefers-reduced-motion: reduce`.
 */
export function AnimatedRevenueValue({ target }: { target: number }) {
  const valueRef = useRef<HTMLSpanElement>(null);
  const finalLabel = `Rp ${ID_INTEGER_FORMATTER.format(target)}`;

  useEffect(() => {
    const el = valueRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const delayMs = 80;
    const durationMs = 950;
    let rafId = 0;
    let startTime: number | null = null;

    el.textContent = "Rp 0";

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = now - startTime;
      if (elapsed < delayMs) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const progress = Math.min((elapsed - delayMs) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = progress >= 1 ? target : Math.round(target * eased);
      el.textContent = `Rp ${ID_INTEGER_FORMATTER.format(current)}`;

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return (
    <span
      className="auth-kpi-value inline-grid font-display text-2xl font-semibold tracking-tight text-ink tabular whitespace-nowrap"
      aria-label={finalLabel}
    >
      <span aria-hidden className="invisible col-start-1 row-start-1 select-none">
        {finalLabel}
      </span>
      <span ref={valueRef} aria-hidden className="col-start-1 row-start-1">
        {finalLabel}
      </span>
    </span>
  );
}

