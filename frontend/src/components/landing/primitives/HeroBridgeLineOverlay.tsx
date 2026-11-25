"use client";

import type { RefObject } from "react";
import {
  CORNERS,
  DOCK_LINE_KEYS,
  SIDE_SEG_KEYS,
  SLIDE_DOT_KEYS,
} from "./hero-bridge-overlay/bridge-overlay.math";

export { updateHeroBridgeOverlay } from "./hero-bridge-overlay/bridge-overlay.updater";

export function HeroBridgeLineOverlay({
  overlayRef,
}: {
  overlayRef: RefObject<SVGSVGElement | null>;
}) {
  return (
    <svg
      ref={overlayRef}
      data-hero-bridge-lines
      aria-hidden="true"
      preserveAspectRatio="none"
      className="hero-bridge-line-svg"
    >
      <g shapeRendering="crispEdges" fill="none">
        {DOCK_LINE_KEYS.map((key) => (
          <line key={key} data-hb-line={key} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {SIDE_SEG_KEYS.map((segKey) => (
          <line
            key={`l-${segKey}`}
            data-hb-side={`l-${segKey}`}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {SIDE_SEG_KEYS.map((segKey) => (
          <line
            key={`r-${segKey}`}
            data-hb-side={`r-${segKey}`}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>

      <g shapeRendering="crispEdges" fill="none">
        {SLIDE_DOT_KEYS.map((key) => (
          <path
            key={key}
            data-hb-sdot={key}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>

      <g>
        {CORNERS.map((corner) => (
          <g key={corner}>
            <path
              data-hb-corner-bracket={corner}
              fill="none"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <path
              data-hb-corner-cross={corner}
              fill="none"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              shapeRendering="crispEdges"
            />
            <rect data-hb-corner-dot={corner} shapeRendering="crispEdges" />
          </g>
        ))}
      </g>
    </svg>
  );
}
