"use client";

import { memo, type RefObject } from "react";
import type { CapabilityDialItem } from "../content/types";
import { computeCylinderPose, DESKTOP_RADIUS, formatTransform } from "./cylinderMath";

export const DialTrack = memo(function DialTrack({
  items,
  itemRefs,
  onSelect,
}: {
  items: readonly CapabilityDialItem[];
  itemRefs: RefObject<(HTMLButtonElement | null)[]>;
  onSelect: (index: number) => void;
}) {
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ perspective: "920px", perspectiveOrigin: "50% 50%" }}
    >
      {items.map((item, i) => {
        const initialPose = computeCylinderPose(i, DESKTOP_RADIUS);
        const isInitial = i === 0;

        return (
          <button
            key={item.title}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            type="button"
            tabIndex={isInitial ? 0 : -1}
            aria-hidden={!initialPose.isFocused || undefined}
            onClick={() => onSelect(i)}
            aria-label={`${i + 1} of ${items.length}: ${item.title} — ${item.detail}`}
            aria-current={isInitial ? "true" : undefined}
            className="font-display absolute top-1/2 left-1/2 cursor-pointer whitespace-nowrap px-3 py-1 text-center text-[clamp(1.5rem,3.5vw,3.75rem)] leading-[1.06] font-semibold uppercase tracking-[-0.03em] transition-colors duration-200 focus-visible:outline-none"
            style={{
              transform: formatTransform(initialPose),
              opacity: initialPose.opacity,
              zIndex: Math.round(20 - Math.abs(i) * 2),
              color: initialPose.isFocused ? "var(--accent)" : "var(--text)",
              pointerEvents:
                initialPose.isVisible && initialPose.opacity > 0.08 ? "auto" : "none",
            }}
          >
            {item.title}
          </button>
        );
      })}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-[25] h-20 bg-gradient-to-b from-[#121314] via-[#121314]/75 to-transparent sm:h-24"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[25] h-20 bg-gradient-to-t from-[#121314] via-[#121314]/75 to-transparent sm:h-24"
      />
    </div>
  );
});

