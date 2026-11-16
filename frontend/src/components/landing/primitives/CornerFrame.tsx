import type { RefObject } from "react";
import { cn } from "@/lib/utils";

type CornerKey = "tl" | "tr" | "bl" | "br";

const CORNER_BRACKET_PATHS: Record<CornerKey, string> = {
  tl: "M1 12V1h11",
  tr: "M1 1h11v11",
  bl: "M1 1v11h11",
  br: "M12 1v11H1",
};

const CORNER_DOT_COORDS: Record<CornerKey, { x: number; y: number }> = {
  tl: { x: 4, y: 4 },
  tr: { x: 7, y: 4 },
  bl: { x: 4, y: 7 },
  br: { x: 7, y: 7 },
};

const CORNERS: readonly CornerKey[] = ["tl", "tr", "bl", "br"];

function CornerCropMark({ corner, simple }: { corner: CornerKey; simple?: boolean }) {
  const dot = CORNER_DOT_COORDS[corner];
  const offsetClass =
    corner === "tl"
      ? "-translate-x-[1px] -translate-y-[1px]"
      : corner === "tr"
        ? "translate-x-[1px] -translate-y-[1px]"
        : corner === "bl"
          ? "-translate-x-[1px] translate-y-[1px]"
          : "translate-x-[1px] translate-y-[1px]";

  return (
    <span data-frame-corner={corner} className="bridge-frame-corner">
      <svg
        viewBox="0 0 13 13"
        width="13"
        height="13"
        aria-hidden="true"
        className={cn("block", offsetClass)}
      >
        <path
          d={CORNER_BRACKET_PATHS[corner]}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="square"
        />
        {!simple ? (
          <rect
            x={dot.x}
            y={dot.y}
            width="2"
            height="2"
            fill="currentColor"
            className="hidden md:block"
          />
        ) : null}
      </svg>
    </span>
  );
}

/**
 * Reusable viewfinder frame with 1px hairlines and 4 corner crop marks.
 * Expands purely via transform + CSS custom properties (`--bridge-expand`), keeping stroke weight
 * crisp at 1px across the full scrub range with zero layout thrashing.
 */
export function CornerFrame({
  frameRef,
  simple = false,
  className,
}: {
  frameRef?: RefObject<HTMLDivElement | null>;
  simple?: boolean;
  className?: string;
}) {
  return (
    <div className="bridge-frame-anchor" aria-hidden="true">
      <div
        ref={frameRef}
        data-bridge-frame
        className={cn("bridge-corner-frame", className)}
      >
        <span data-frame-edge="top" className="bridge-frame-edge" />
        <span data-frame-edge="right" className="bridge-frame-edge" />
        <span data-frame-edge="bottom" className="bridge-frame-edge" />
        <span data-frame-edge="left" className="bridge-frame-edge" />

        {CORNERS.map((corner) => (
          <CornerCropMark key={corner} corner={corner} simple={simple} />
        ))}
      </div>
    </div>
  );
}

