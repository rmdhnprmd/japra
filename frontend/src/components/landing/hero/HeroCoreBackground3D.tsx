"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { MQ } from "../motion/tokens";
import { useIdleEffect } from "../motion/use-idle-effect";

const DevDebugPanel =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./HeroDebugPanel").then((m) => m.HeroDebugPanel), {
        ssr: false,
      })
    : null;

const STATIC_SCAN_LINES = Array.from({ length: 42 }, (_, i) => ({
  id: i,
  y: 128 + i * 11,
}));

/** Static SVG horizontal-louver knot fallback for SSR and prefers-reduced-motion. */
function StaticLouverKnotFallbackSvg() {
  return (
    <svg
      viewBox="0 0 1200 720"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="h-full w-full opacity-55 select-none"
    >
      <defs>
        <clipPath id="japra-knot-ribbon-clip">
          <path
            d="M 608 140 C 756 142 820 264 786 352 C 760 416 742 520 714 580 C 684 622 652 574 676 490 C 698 416 668 358 584 390 C 510 418 486 498 470 558 C 446 610 404 548 430 456 C 454 374 422 300 458 232 C 492 168 544 138 608 140 Z"
            strokeWidth="62"
            stroke="#fff"
          />
        </clipPath>
        <linearGradient id="japra-louver-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
        </linearGradient>
      </defs>

      <g clipPath="url(#japra-knot-ribbon-clip)">
        {STATIC_SCAN_LINES.map((line) => (
          <line
            key={line.id}
            x1="340"
            y1={line.y}
            x2="860"
            y2={line.y}
            stroke="url(#japra-louver-sheen)"
            strokeWidth={line.id % 2 === 0 ? "3.2" : "2.2"}
          />
        ))}
      </g>

      <path
        d="M 608 140 C 756 142 820 264 786 352 C 760 416 742 520 714 580 C 684 622 652 574 676 490 C 698 416 668 358 584 390 C 510 418 486 498 470 558 C 446 610 404 548 430 456 C 454 374 422 300 458 232 C 492 168 544 138 608 140 Z"
        fill="none"
        stroke="#afb8c2"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Single-pass GPU-morphing sculpted horizontal-louver ribbon knot for #hero-section.
 * Zero lights, zero post-processing render targets, zero JS buffer uploads per frame,
 * unified GSAP ticker scheduling, adaptive quality fallback, and automatic offscreen/hidden sleep.
 */
export function HeroCoreBackground3D() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  useIdleEffect(
    async (isCancelled) => {
      const mount = mountRef.current;
      const wrapper = wrapperRef.current;
      if (!mount || !wrapper) return;
      if (window.matchMedia(MQ.reduce).matches) return;

      const { mountHeroCoreScene } = await import("./heroCoreScene");
      if (isCancelled() || !mountRef.current || !wrapperRef.current) return;

      return mountHeroCoreScene(mountRef.current, wrapperRef.current);
    },
    { fallbackMs: 120 },
  );

  useEffect(() => {
    if (window.matchMedia(MQ.reduce).matches) {
      mountRef.current?.removeAttribute("data-webgl-ready");
    }
  }, []);

  return (
    <div
      ref={wrapperRef}
      data-intro="hero-core-bg"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 select-none"
    >
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div
          ref={mountRef}
          className="pointer-events-none h-full w-full [&[data-webgl-ready=true]+div]:hidden"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <StaticLouverKnotFallbackSvg />
        </div>

        {/* Vignette mask so the sculpted 3D silhouette blends seamlessly into #121314 */}
        <div
          data-hero-vignette
          className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(ellipse_88%_78%_at_50%_48%,transparent_38%,#121314_100%)]"
        />
      </div>
      {DevDebugPanel ? <DevDebugPanel /> : null}
    </div>
  );
}
