"use client";

import { PixelXMarker } from "../primitives/BlueprintGrid";
import { useFooterWordmarkStage } from "./wordmark/useFooterWordmarkStage";
import { WordmarkCatSprite } from "./wordmark/WordmarkCatSprite";
import { WORDMARK_LETTERS } from "./wordmark/wordmarkTypes";

/**
 * Monumental `JAPRAERP` Swiss display lockup with smooth pointer-proximity
 * kinetic ripple, 1px drafting crosshair, and an autonomous NPC Cat that
 * walks, sprints from mouse movement, stretches, leaps, perches inside
 * letter holes, and climbs up/down the typography stems.
 */
export function FooterMonumentWordmark() {
  const {
    stageRef,
    wordRef,
    hairlineRef,
    glyphRefs,
    shadowRefs,
    catRootRef,
    handlePointerMove,
    handlePointerLeave,
    handleStageClick,
  } = useFooterWordmarkStage();

  return (
    <div className="relative border-r border-b border-l border-solid border-[var(--nc-border)] select-none">
      <PixelXMarker corner="bl" />
      <PixelXMarker corner="br" />

      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handleStageClick}
        className="relative overflow-hidden px-4 pt-9 pb-7 sm:px-8 sm:pt-12 sm:pb-10 lg:pt-14 lg:pb-11"
      >
        {/* 1px drafting crosshair hairline tracking pointer inside blueprint frame */}
        <span
          ref={hairlineRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute top-0 bottom-0 left-0 w-px bg-[#121314]/35 will-change-transform motion-reduce:hidden"
        >
          <span className="absolute top-0 -left-[2.5px] size-[6px] bg-[#121314]" />
          <span className="absolute bottom-0 -left-[2.5px] size-[6px] bg-[#121314]" />
        </span>

        <div
          ref={wordRef}
          aria-hidden="true"
          className="relative z-10 flex w-full items-center justify-center"
        >
          <p className="inline-flex items-baseline justify-center font-display text-[clamp(3.25rem,14.2vw,12.25rem)] leading-[0.82] font-extrabold uppercase tracking-[-0.035em] text-[#121314]">
            {WORDMARK_LETTERS.map((char, idx) => (
              <span key={`${char}-${idx}`} className="relative inline-block">
                <span
                  ref={(el) => {
                    shadowRefs.current[idx] = el;
                  }}
                  style={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 text-[#6b21a8] will-change-transform motion-reduce:hidden"
                >
                  {char}
                </span>
                <span
                  ref={(el) => {
                    glyphRefs.current[idx] = el;
                  }}
                  className="relative inline-block will-change-transform motion-reduce:transform-none"
                >
                  {char}
                </span>
              </span>
            ))}
          </p>
        </div>

        {/* Autonomous NPC Cat Layer */}
        <WordmarkCatSprite rootRef={catRootRef} />
      </div>
    </div>
  );
}
