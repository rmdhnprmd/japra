"use client";

import { useMemo, useRef } from "react";
import { BRIDGE_CONTENT, bridgeParams } from "../content/bridgeContent";
import { splitTextToWordChars } from "../motion/splitTextChars";
import { CornerFrame } from "../primitives/CornerFrame";
import { HeroBridgeLineOverlay } from "../primitives/HeroBridgeLineOverlay";
import { useBridgeScroll } from "@/hooks/useBridgeScroll";

const REDUCED_HEART_PATH =
  "M 60 100 C 57 97 10 66 10 34 C 10 15 25 4 40 4 C 50 4 56 10 60 17 C 64 10 70 4 80 4 C 95 4 110 15 110 34 C 110 66 63 97 60 100 Z";

const REDUCED_SCAN_ROWS = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  y: 4 + idx * 4.2,
}));

/** Static purple scanline heart shown exclusively under `prefers-reduced-motion: reduce`. */
function StaticReducedHeartSvg() {
  return (
    <div aria-hidden="true" className="bridge-reduced-heart pointer-events-none select-none">
      <svg viewBox="0 0 120 106" className="h-[clamp(6.5rem,16svh,9.5rem)] w-auto">
        <defs>
          <clipPath id="japra-bridge-reduced-heart-clip">
            <path d={REDUCED_HEART_PATH} />
          </clipPath>
          <linearGradient id="japra-bridge-reduced-heart-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={bridgeParams.heartColorHighlight} />
            <stop offset="55%" stopColor={bridgeParams.heartColorBase} />
            <stop offset="100%" stopColor={bridgeParams.heartColorShadow} />
          </linearGradient>
        </defs>
        <path d={REDUCED_HEART_PATH} fill="url(#japra-bridge-reduced-heart-grad)" />
        <g clipPath="url(#japra-bridge-reduced-heart-clip)">
          {REDUCED_SCAN_ROWS.map((row) => (
            <line
              key={row.id}
              x1="6"
              y1={row.y}
              x2="114"
              y2={row.y}
              stroke={bridgeParams.heartGlowColor}
              strokeOpacity={row.id % 2 === 0 ? 0.52 : 0.25}
              strokeWidth={row.id % 2 === 0 ? "1.6" : "0.9"}
            />
          ))}
        </g>
        <path
          d={REDUCED_HEART_PATH}
          fill="none"
          stroke={bridgeParams.heartColorShadow}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

/**
 * Pinned scroll transition bridging Hero -> Eight Guarantees:
 * - Coordinates viewfinder framing, background Obsidian -> Nebula Lavender morph,
 *   purple duotone 3D scanline transition, split-text character reveal, and upward wipe exit.
 * - Falls back cleanly to a static purple panel under `prefers-reduced-motion: reduce`.
 */
export function BridgeSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const lineOverlayRef = useRef<SVGSVGElement>(null);
  const leftLabelRef = useRef<HTMLParagraphElement>(null);
  const rightLabelRef = useRef<HTMLParagraphElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);

  useBridgeScroll({
    sectionRef,
    frameRef,
    lineOverlayRef,
    leftLabelRef,
    rightLabelRef,
    headlineRef,
  });

  const splitWords = useMemo(
    () => splitTextToWordChars(BRIDGE_CONTENT.headline),
    [],
  );

  return (
    <section
      ref={sectionRef}
      id="bridge-section"
      data-bridge-section
      aria-labelledby="bridge-headline"
      className="bridge-section select-none"
    >
      <div className="bridge-viewport">
        <HeroBridgeLineOverlay overlayRef={lineOverlayRef} />
        <CornerFrame frameRef={frameRef} />
        <StaticReducedHeartSvg />

        <div className="bridge-content-anchor">
          <div className="bp-container pointer-events-none relative z-10 grid w-full items-center gap-6 px-6 text-center sm:px-10 md:grid-cols-[1fr_auto_1fr] md:gap-8 lg:gap-10 lg:px-14">
            <p
              ref={leftLabelRef}
              data-bridge-label="left"
              className="pointer-events-none font-mono text-xs leading-none tracking-[0.06em] whitespace-nowrap md:justify-self-end md:text-right"
            >
              {BRIDGE_CONTENT.leftLabel}
            </p>

            <h2
              ref={headlineRef}
              id="bridge-headline"
              data-bridge-headline
              aria-label={BRIDGE_CONTENT.headline}
              className="bridge-headline-legible font-display pointer-events-none mx-auto max-w-[14ch] text-[clamp(2.25rem,6.2vw,5.5rem)] leading-[0.94] font-bold tracking-[-0.035em] uppercase"
            >
              <span aria-hidden="true" className="inline-flex flex-wrap justify-center gap-x-[0.28em] gap-y-1">
                {splitWords.map((wordToken) => (
                  <span key={wordToken.id} className="inline-block whitespace-nowrap">
                    {wordToken.chars.map((charToken) => (
                      <span
                        key={charToken.id}
                        data-bridge-char
                        className="inline-block"
                      >
                        {charToken.char}
                      </span>
                    ))}
                  </span>
                ))}
              </span>
            </h2>

            <p
              ref={rightLabelRef}
              data-bridge-label="right"
              className="pointer-events-none font-mono text-xs leading-none tracking-[0.06em] whitespace-nowrap md:justify-self-start md:text-left"
            >
              {BRIDGE_CONTENT.rightLabel}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
