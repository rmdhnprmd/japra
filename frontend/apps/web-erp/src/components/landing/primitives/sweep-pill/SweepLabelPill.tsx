import type { RefObject } from "react";
import { cn } from "@/lib/utils";
import {
  PILL_SWEEP_COLORS,
  SIZE_CLASSES,
  type SweepPillSize,
} from "./sweep-pill.config";

type SweepLabelPillProps = {
  size: SweepPillSize;
  displayLabel: string;
  surfaceClassName: string;
  pillRef: RefObject<HTMLSpanElement | null>;
};

export function SweepLabelPill({
  size,
  displayLabel,
  surfaceClassName,
  pillRef,
}: SweepLabelPillProps) {
  const styles = SIZE_CLASSES[size];

  return (
    <span
      ref={pillRef}
      className={cn(
        "relative inline-flex flex-1 shrink-0 items-center justify-center overflow-hidden rounded-full font-medium leading-none tracking-[-0.01em] sm:flex-none",
        styles.pill,
        surfaceClassName,
      )}
    >
      {PILL_SWEEP_COLORS.map((color, idx) => (
        <span
          key={idx}
          data-pill-sweep
          aria-hidden
          style={{ backgroundColor: color, opacity: 0 }}
          className="pointer-events-none absolute inset-y-0 -inset-x-[22%] group-hover:will-change-transform group-focus-visible:will-change-transform"
        />
      ))}
      <span className="sr-only">{displayLabel}</span>
      <span
        key={displayLabel}
        aria-hidden
        className="relative z-10 inline-flex items-center whitespace-nowrap"
      >
        {Array.from(displayLabel).map((char, idx) =>
          char === " " ? (
            <span key={idx} className="inline-block whitespace-pre">
              {" "}
            </span>
          ) : (
            <span
              key={idx}
              data-pill-char
              className="sweep-pill-char group-hover:will-change-[transform,font-variation-settings] group-focus-visible:will-change-[transform,font-variation-settings]"
            >
              {char}
            </span>
          ),
        )}
      </span>
    </span>
  );
}

