"use client";

import { cn } from "@/lib/utils";
import {
  getSurfaceInkAndShadow,
  SIZE_CLASSES,
  type SweepPillCtaProps,
} from "./sweep-pill/sweep-pill.config";
import { SweepCircleBadge } from "./sweep-pill/SweepCircleBadge";
import { SweepLabelPill } from "./sweep-pill/SweepLabelPill";
import { useSweepPillMotion } from "./sweep-pill/useSweepPillMotion";

export type { SweepPillCtaProps };

/**
 * Primary CTA pill with Loopsii-inspired GSAP hover choreography:
 * at rest a circle arrow badge and label pill sit side by side; on hover the
 * circle morphs into a glowing tilted oval while angled theme-color bands
 * sweep left-to-right across both surfaces. Supports both anchor links and buttons.
 */
export function SweepPillCta(props: SweepPillCtaProps) {
  const { label, size = "md", className } = props;
  const isDisabled = props.href === undefined && Boolean(props.disabled || props.busy);
  const isBusy = props.href === undefined && Boolean(props.busy);
  const displayLabel = isBusy ? (props.busyLabel ?? "Sending…") : label;

  const { setRootRef, refs, handlers } = useSweepPillMotion(isDisabled, displayLabel);
  const surfaceClassName = getSurfaceInkAndShadow(isDisabled);

  const rootClassName = cn(
    "btn group relative inline-flex items-center gap-[3px] rounded-full bg-transparent p-0 shadow-none",
    SIZE_CLASSES[size].root,
    className,
  );

  const innerContent = (
    <>
      <SweepCircleBadge
        size={size}
        isDisabled={isDisabled}
        isBusy={isBusy}
        surfaceClassName={surfaceClassName}
        badgeBgRef={refs.badgeBgRef}
        arrowBoxRef={refs.arrowBoxRef}
        arrowOutRef={refs.arrowOutRef}
        arrowInRef={refs.arrowInRef}
      />
      <SweepLabelPill
        size={size}
        displayLabel={displayLabel}
        surfaceClassName={surfaceClassName}
        pillRef={refs.pillRef}
      />
    </>
  );

  if (props.href !== undefined) {
    return (
      <a
        ref={setRootRef}
        href={props.href}
        data-cursor-mode="ignore"
        {...handlers}
        className={rootClassName}
      >
        {innerContent}
      </a>
    );
  }

  return (
    <button
      ref={setRootRef}
      type={props.type ?? "button"}
      disabled={isDisabled}
      onClick={props.onClick}
      data-cursor-mode="ignore"
      {...handlers}
      className={rootClassName}
    >
      {innerContent}
    </button>
  );
}
