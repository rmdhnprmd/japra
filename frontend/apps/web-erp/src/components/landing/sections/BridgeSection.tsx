"use client";

import { useMemo, useRef } from "react";
import { BRIDGE_CONTENT } from "../content/bridgeContent";
import { splitTextToWordChars } from "../motion/splitTextChars";
import { CornerFrame } from "../primitives/CornerFrame";
import { HeroBridgeLineOverlay } from "../primitives/HeroBridgeLineOverlay";
import { useBridgeScroll } from "@/hooks/useBridgeScroll";
import { StaticReducedHeartSvg } from "./bridge/StaticReducedHeartSvg";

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
