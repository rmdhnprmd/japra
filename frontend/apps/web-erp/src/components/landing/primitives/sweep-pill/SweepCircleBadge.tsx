import type { RefObject } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CIRCLE_SWEEP_COLORS,
  SIZE_CLASSES,
  type SweepPillSize,
} from "./sweep-pill.config";

type ArrowLayerProps = {
  layerRef: RefObject<HTMLSpanElement | null>;
  iconClassName: string;
  isBusy: boolean;
  hiddenInitially?: boolean;
};

function ArrowShootLayer({
  layerRef,
  iconClassName,
  isBusy,
  hiddenInitially = false,
}: ArrowLayerProps) {
  return (
    <span
      ref={layerRef}
      style={hiddenInitially ? { opacity: 0 } : undefined}
      className={cn(
        "absolute inset-0 inline-flex items-center justify-center group-hover:will-change-transform group-focus-visible:will-change-transform",
        isBusy && "invisible",
      )}
    >
      <ArrowUpRight className={cn("shrink-0", iconClassName)} strokeWidth={2.25} />
    </span>
  );
}

type SweepCircleBadgeProps = {
  size: SweepPillSize;
  isDisabled: boolean;
  isBusy: boolean;
  surfaceClassName: string;
  badgeBgRef: RefObject<HTMLSpanElement | null>;
  arrowBoxRef: RefObject<HTMLSpanElement | null>;
  arrowOutRef: RefObject<HTMLSpanElement | null>;
  arrowInRef: RefObject<HTMLSpanElement | null>;
};

export function SweepCircleBadge({
  size,
  isDisabled,
  isBusy,
  surfaceClassName,
  badgeBgRef,
  arrowBoxRef,
  arrowOutRef,
  arrowInRef,
}: SweepCircleBadgeProps) {
  const styles = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center text-[var(--cta-ink)] transition-colors duration-200 delay-75",
        !isDisabled &&
          "group-hover:text-[var(--cta-sweep-ink)] group-focus-visible:text-[var(--cta-sweep-ink)]",
        styles.circle,
      )}
    >
      <span
        ref={badgeBgRef}
        className={cn(
          "absolute inset-0 overflow-hidden rounded-full group-hover:will-change-transform group-focus-visible:will-change-transform",
          surfaceClassName,
        )}
      >
        {CIRCLE_SWEEP_COLORS.map((color, idx) => (
          <span
            key={idx}
            data-circle-sweep
            style={{ backgroundColor: color, opacity: 0 }}
            className="pointer-events-none absolute inset-y-0 -inset-x-[25%] group-hover:will-change-transform group-focus-visible:will-change-transform"
          />
        ))}
      </span>

      <span
        ref={arrowBoxRef}
        className={cn(
          "relative z-10 inline-flex items-center justify-center overflow-hidden",
          styles.iconBox,
        )}
      >
        {isBusy ? (
          <Loader2 className={cn("animate-spin shrink-0", styles.icon)} />
        ) : null}
        <ArrowShootLayer
          layerRef={arrowOutRef}
          iconClassName={styles.icon}
          isBusy={isBusy}
        />
        <ArrowShootLayer
          layerRef={arrowInRef}
          iconClassName={styles.icon}
          isBusy={isBusy}
          hiddenInitially
        />
      </span>
    </span>
  );
}

