"use client";

import * as React from "react";

type RevealProps = {
  children: React.ReactNode;
  className?: string;
  /** Delay in milliseconds before the element animates in. */
  delay?: number;
  as?: "div" | "section" | "li" | "span" | "article";
};

/**
 * Scroll-triggered reveal wrapper. Fades, lifts and de-blurs its children
 * the first time they enter the viewport.
 */
export function Reveal({ children, className = "", delay = 0, as = "div" }: RevealProps) {
  const ref = React.useRef<HTMLElement | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    // Check if element is in or near viewport
    const checkViewport = () => {
      if (!node) return false;
      const rect = node.getBoundingClientRect();
      return rect.top < window.innerHeight + 150 && rect.bottom > -100;
    };

    // If already in or near viewport on mount, reveal immediately
    if (checkViewport()) {
      requestAnimationFrame(() => setVisible(true));
      return;
    }

    // Fallback if IntersectionObserver is unsupported
    if (typeof IntersectionObserver === "undefined") {
      requestAnimationFrame(() => setVisible(true));
      return;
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
      window.removeEventListener("resize", onScroll);
    };

    const triggerReveal = () => {
      setVisible(true);
      cleanup();
    };

    const onScroll = () => {
      if (checkViewport()) {
        triggerReveal();
      }
    };

    try {
      observer = new IntersectionObserver(
        (entries) => {
          const [entry] = entries;
          if (entry && (entry.isIntersecting || entry.intersectionRatio > 0)) {
            triggerReveal();
          }
        },
        // Low threshold and generous rootMargin for mobile screens
        { threshold: [0, 0.01], rootMargin: "0px 0px 120px 0px" }
      );
      observer.observe(node);
    } catch {
      triggerReveal();
      return;
    }

    // Passive scroll/resize listeners guarantee visibility on mobile momentum scrolling
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // Safety timeout: never leave sections invisible if mobile observer is delayed
    safetyTimer = setTimeout(triggerReveal, 2000);

    return cleanup;
  }, []);

  const Tag = as as React.ElementType;
  return (
    <Tag
      ref={ref}
      data-visible={visible}
      className={`lp-reveal ${className}`}
      style={{ "--lp-delay": `${delay}ms` } as React.CSSProperties}
    >
      {children}
    </Tag>
  );
}

