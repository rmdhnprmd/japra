"use client";

import * as React from "react";

type CountUpProps = {
  to: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
};

/** Animated number that counts up once it scrolls into view. */
export function CountUp({ to, decimals = 0, prefix = "", suffix = "", duration = 1800, className }: CountUpProps) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = React.useState(0);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;

    let started = false;

    const runCount = () => {
      if (started) return;
      started = true;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 4);
        setValue(to * eased);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const inViewport = () => {
      if (!node) return false;
      const rect = node.getBoundingClientRect();
      return rect.top < window.innerHeight + 80 && rect.bottom > 0;
    };

    // If unsupported or already in viewport on mount, start immediately
    if (typeof IntersectionObserver === "undefined" || inViewport()) {
      runCount();
      return () => cancelAnimationFrame(frame);
    }

    let observer: IntersectionObserver | null = null;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      window.removeEventListener("scroll", onScroll);
    };

    const triggerCount = () => {
      runCount();
      cleanup();
    };

    const onScroll = () => {
      if (inViewport()) {
        triggerCount();
      }
    };

    try {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry && (entry.isIntersecting || entry.intersectionRatio > 0)) {
            triggerCount();
          }
        },
        { threshold: [0, 0.05], rootMargin: "0px 0px 80px 0px" }
      );
      observer.observe(node);
    } catch {
      triggerCount();
      return () => cancelAnimationFrame(frame);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    safetyTimer = setTimeout(triggerCount, 2200);

    return () => {
      cleanup();
      cancelAnimationFrame(frame);
    };
  }, [to, duration]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

