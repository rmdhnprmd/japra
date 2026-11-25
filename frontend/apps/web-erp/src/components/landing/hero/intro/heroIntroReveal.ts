import { groupByVisualLine } from "../../motion/heroTextScroll";
import { scheduleNavSeamDrawSequence } from "./heroIntroNavReveal";
import type {
  GsapInstance,
  HeroIntroTargets,
  SplitTextClass,
} from "./heroIntroTypes";

export type { SplitTextClass };

function scheduleMaskedLineRows(
  tl: gsap.core.Timeline,
  lines: HTMLElement[][],
  startAt: number,
  duration: number,
  stagger: number,
) {
  lines.forEach((lineEls, idx) => {
    tl.to(
      lineEls,
      {
        yPercent: 0,
        duration,
        ease: "power4.out",
      },
      startAt + idx * stagger,
    );
  });
}

/** Schedules masked Hero headline, subhead (`SplitText`), and CTA line reveals starting at `5.20s`. */
export function scheduleIntroTypography(
  gsap: GsapInstance,
  SplitText: SplitTextClass,
  tl: gsap.core.Timeline,
  targets: HeroIntroTargets,
): InstanceType<SplitTextClass> | null {
  const rotatorLines = groupByVisualLine(targets.rotatorWords);
  const softLines = groupByVisualLine(targets.softWords);
  const ctaLines = groupByVisualLine(targets.ctaItems);

  // Begin Hero typography cleanly after Phase 2 finishes docking & inverting onto Obsidian (5.04s)
  scheduleMaskedLineRows(tl, rotatorLines, 5.2, 0.52, 0.055);

  const softStart = 5.2 + Math.max(1, rotatorLines.length) * 0.055;
  scheduleMaskedLineRows(tl, softLines, softStart, 0.52, 0.055);

  const subStart = Math.min(
    5.44,
    softStart + Math.max(1, softLines.length) * 0.055 + 0.02,
  );
  let subheadSplit: InstanceType<SplitTextClass> | null = null;
  if (targets.subhead) {
    subheadSplit = SplitText.create(targets.subhead, {
      type: "lines",
      mask: "lines",
    });
    gsap.set(targets.subhead, { opacity: 1 });
    if (subheadSplit.lines.length > 0) {
      gsap.set(subheadSplit.lines, {
        yPercent: 120,
        willChange: "transform",
      });
      tl.to(
        subheadSplit.lines,
        {
          yPercent: 0,
          duration: 0.48,
          stagger: 0.05,
          ease: "power4.out",
        },
        subStart,
      );
    }
  }

  scheduleMaskedLineRows(
    tl,
    ctaLines,
    Math.min(5.54, subStart + 0.06),
    0.48,
    0.055,
  );
  return subheadSplit;
}

/**
 * Schedules the post-transform Hero reveal sequence (`5.08s -> ~6.30s`):
 * ledger grid, header container, and the Blueprint Seam Draw navbar reveal.
 */
export function scheduleHeroRevealSequence(
  gsap: GsapInstance,
  tl: gsap.core.Timeline,
  targets: HeroIntroTargets,
): void {
  if (targets.ledgerGrid) {
    tl.to(
      targets.ledgerGrid,
      { opacity: 1, duration: 0.56, ease: "power2.out" },
      5.08,
    );
  }

  tl.call(
    () => {
      window.dispatchEvent(new CustomEvent("japra:hero-reveal"));
    },
    undefined,
    5.08,
  );

  if (targets.header) {
    tl.to(
      targets.header,
      { opacity: 1, duration: 0.14, ease: "power2.out" },
      5.08,
    );
  }

  scheduleNavSeamDrawSequence(gsap, tl, targets);
}
