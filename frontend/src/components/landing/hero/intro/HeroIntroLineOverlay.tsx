"use client";

import { useImperativeHandle, useRef, type RefObject } from "react";
import { type HeroIntroMetrics, measureHeroIntroMetrics } from "./introLineMetrics";
import { type IntroLineElements, updateIntroLines } from "./introLineRenderer";

export type { HeroIntroMetrics };
export { measureHeroIntroMetrics };

export type HeroIntroLineOverlayHandle = {
  measure: () => HeroIntroMetrics;
  update: (loadProgress: number, revealProgress?: number) => void;
};

/**
 * Symmetric Act 1 SVG blueprint line choreography (`SIM 3C` / `loopsii.com` style):
 * outer corner dots + `2H/2V` full-bleed hairlines converge onto a centered sculpture square,
 * then expand and split-dock directly onto `#hero-section`'s measured `[data-hero-cell]` bounds.
 */
export function HeroIntroLineOverlay({
  controllerRef,
}: {
  controllerRef: RefObject<HeroIntroLineOverlayHandle | null>;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const metricsRef = useRef<HeroIntroMetrics | null>(null);

  const lineTopRef = useRef<SVGLineElement>(null);
  const lineBottomRef = useRef<SVGLineElement>(null);
  const lineLeftRef = useRef<SVGLineElement>(null);
  const lineRightRef = useRef<SVGLineElement>(null);
  const lineHeadlineRef = useRef<SVGLineElement>(null);
  const lineSplitRef = useRef<SVGLineElement>(null);

  const dotOuterTL = useRef<SVGPathElement>(null);
  const dotOuterTR = useRef<SVGPathElement>(null);
  const dotOuterBL = useRef<SVGPathElement>(null);
  const dotOuterBR = useRef<SVGPathElement>(null);
  const dotHbL = useRef<SVGPathElement>(null);
  const dotHbR = useRef<SVGPathElement>(null);
  const dotSpA = useRef<SVGPathElement>(null);
  const dotSpB = useRef<SVGPathElement>(null);

  useImperativeHandle(controllerRef, () => {
    const ensureMetrics = (): HeroIntroMetrics => {
      if (!metricsRef.current) {
        metricsRef.current = measureHeroIntroMetrics();
      }
      return metricsRef.current;
    };

    let cachedElements: IntroLineElements | null = null;
    const getElements = (): IntroLineElements | null => {
      if (cachedElements) return cachedElements;
      if (!lineTopRef.current) return null;
      cachedElements = {
        lineTop: lineTopRef.current,
        lineBottom: lineBottomRef.current,
        lineLeft: lineLeftRef.current,
        lineRight: lineRightRef.current,
        lineHeadline: lineHeadlineRef.current,
        lineSplit: lineSplitRef.current,
        dotOuterTL: dotOuterTL.current,
        dotOuterTR: dotOuterTR.current,
        dotOuterBL: dotOuterBL.current,
        dotOuterBR: dotOuterBR.current,
        dotHbL: dotHbL.current,
        dotHbR: dotHbR.current,
        dotSpA: dotSpA.current,
        dotSpB: dotSpB.current,
      };
      return cachedElements;
    };

    return {
      measure: () => {
        const m = measureHeroIntroMetrics();
        metricsRef.current = m;
        if (svgRef.current) {
          svgRef.current.setAttribute("viewBox", `0 0 ${m.vw} ${m.vh}`);
        }
        return m;
      },
      update: (loadProgress: number, revealProgress = 0) => {
        const elements = getElements();
        if (!elements) return;
        updateIntroLines(
          elements,
          ensureMetrics(),
          loadProgress,
          revealProgress,
        );
      },
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="pointer-events-none fixed inset-0 z-[91] h-full w-full overflow-visible"
    >
      <line ref={lineTopRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line ref={lineBottomRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line ref={lineLeftRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line ref={lineRightRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line ref={lineHeadlineRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line ref={lineSplitRef} strokeWidth="1" vectorEffect="non-scaling-stroke" />

      <path ref={dotOuterTL} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotOuterTR} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotOuterBL} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotOuterBR} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotHbL} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotHbR} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotSpA} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path ref={dotSpB} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
