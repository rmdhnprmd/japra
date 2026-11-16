type GsapInstance = typeof import("gsap")["gsap"];

export type HeroTextScrollTargets = {
  eyebrowMasks: HTMLElement[];
  headlineMasks: HTMLElement[];
  subhead: HTMLElement | null;
};

export type HeroTextExitOptions = {
  /** Timeline span allocated to the Hero text exit (e.g. 0.22 in bridgeTimeline). */
  exitDuration: number;
};

/** Group elements by their un-transformed mask row so words on the same line animate as one slice. */
export function groupByVisualLine(elements: HTMLElement[]): HTMLElement[][] {
  if (elements.length === 0) return [];
  const entries = elements.map((el) => {
    const anchor = el.closest<HTMLElement>(".intro-line-mask") ?? el;
    return { el, top: anchor.getBoundingClientRect().top };
  });
  entries.sort((a, b) => a.top - b.top);

  const lines: HTMLElement[][] = [];
  let currentTop = entries[0].top;
  let currentLine: HTMLElement[] = [];

  for (const entry of entries) {
    if (Math.abs(entry.top - currentTop) > 8) {
      lines.push(currentLine);
      currentLine = [entry.el];
      currentTop = entry.top;
    } else {
      currentLine.push(entry.el);
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  return lines;
}

/**
 * Queries the scroll-animation wrapper nodes inside `#hero-section`.
 * Targets `.intro-line-mask` wrappers and `[data-hero-float="subhead"]` rather than inner
 * `[data-intro]` nodes so entrance and scroll timelines never overwrite each other's transforms.
 */
export function queryHeroTextScrollTargets(
  gsap: GsapInstance,
  heroSection: HTMLElement | null,
): HeroTextScrollTargets {
  if (!heroSection) {
    return { eyebrowMasks: [], headlineMasks: [], subhead: null };
  }

  const eyebrowMasks = gsap.utils.toArray<HTMLElement>(
    '[data-hero-float="eyebrows"] .intro-line-mask',
    heroSection,
  );
  const eyebrowFallback =
    eyebrowMasks.length > 0
      ? eyebrowMasks
      : gsap.utils.toArray<HTMLElement>('[data-hero-float="eyebrows"]', heroSection);

  const headlineMasks = gsap.utils.toArray<HTMLElement>(
    "#hero-title .intro-line-mask",
    heroSection,
  );
  const subhead = heroSection.querySelector<HTMLElement>('[data-hero-float="subhead"]');

  return {
    eyebrowMasks: eyebrowFallback,
    headlineMasks,
    subhead,
  };
}

/**
 * Schedules a stationary bottom-to-top staggered fade on Hero text lines
 * (automatically reversing into a top-to-bottom reveal when scrolling back up).
 */
export function scheduleHeroTextExit(
  tl: gsap.core.Timeline,
  targets: HeroTextScrollTargets,
  { exitDuration }: HeroTextExitOptions,
): void {
  const rows: HTMLElement[][] = [
    ...groupByVisualLine(targets.eyebrowMasks),
    ...groupByVisualLine(targets.headlineMasks),
    ...(targets.subhead ? [[targets.subhead]] : []),
  ];
  const total = rows.length;

  rows.forEach((rowEls, rowIdx) => {
    const bottomToTopRatio = total <= 1 ? 0 : (total - 1 - rowIdx) / (total - 1);
    const fadeStart = exitDuration * 0.48 * bottomToTopRatio;
    const fadeDuration = exitDuration * (0.34 + 0.18 * bottomToTopRatio);

    tl.fromTo(
      rowEls,
      { opacity: 1 },
      {
        opacity: 0,
        duration: fadeDuration,
        ease: "power2.inOut",
      },
      fadeStart,
    );
  });
}

