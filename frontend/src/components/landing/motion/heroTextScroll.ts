type GsapInstance = typeof import("gsap")["gsap"];

export type HeroTextScrollTargets = {
  headlineMasks: HTMLElement[];
  subhead: HTMLElement | null;
  ctaMasks: HTMLElement[];
};

export type HeroTextExitOptions = {
  /** Timeline span allocated to the Hero text exit (e.g. 0.22 in bridgeTimeline). */
  exitDuration: number;
  /** Masked `yPercent` slide-out (zero fade) vs legacy opacity fade fallback. */
  mode?: "mask" | "fade";
};

/** Group elements by their un-transformed mask row so words on the same line animate as one slice. */
export function groupByVisualLine(elements: HTMLElement[]): HTMLElement[][] {
  if (elements.length === 0) return [];
  const entries = elements.map((el) => {
    const anchor = el.closest<HTMLElement>(".intro-line-mask, .hero-exit-mask") ?? el;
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
 * Targets `[data-hero-exit]` wrappers nested inside `.intro-line-mask` / `.hero-exit-mask` so
 * entrance (`[data-intro]`) and scroll timelines remain isolated without fading mask boxes.
 */
export function queryHeroTextScrollTargets(
  gsap: GsapInstance,
  heroSection: HTMLElement | null,
): HeroTextScrollTargets {
  if (!heroSection) {
    return { headlineMasks: [], subhead: null, ctaMasks: [] };
  }

  const headlineExit = gsap.utils.toArray<HTMLElement>(
    "#hero-title [data-hero-exit]",
    heroSection,
  );
  const headlineMasks =
    headlineExit.length > 0
      ? headlineExit
      : gsap.utils.toArray<HTMLElement>("#hero-title .intro-line-mask", heroSection);

  const subhead =
    heroSection.querySelector<HTMLElement>('[data-hero-exit="subhead"]') ??
    heroSection.querySelector<HTMLElement>('[data-hero-float="subhead"]');

  const ctaMasks = gsap.utils.toArray<HTMLElement>(
    '[data-hero-float="ctas"] [data-hero-exit="cta"]',
    heroSection,
  );

  return {
    headlineMasks,
    subhead,
    ctaMasks,
  };
}

const HERO_EXIT_MODES = {
  fade: { from: { opacity: 1 }, to: { opacity: 0 }, ease: "power2.inOut" },
  mask: { from: { yPercent: 0 }, to: { yPercent: 128 }, ease: "power2.in" },
} as const;

/**
 * Schedules a bottom-to-top staggered exit on Hero text and CTA lines.
 * Default `"mask"` mode slides elements cleanly downward inside `.hero-exit-mask` (`opacity: 1`, zero fade).
 */
export function scheduleHeroTextExit(
  tl: gsap.core.Timeline,
  targets: HeroTextScrollTargets,
  { exitDuration, mode = "mask" }: HeroTextExitOptions,
): void {
  const rows: HTMLElement[][] = [
    ...groupByVisualLine(targets.headlineMasks),
    ...(targets.subhead ? [[targets.subhead]] : []),
    ...groupByVisualLine(targets.ctaMasks),
  ];
  const total = rows.length;
  const { from, to, ease } = HERO_EXIT_MODES[mode];

  rows.forEach((rowEls, rowIdx) => {
    const bottomToTopRatio = total <= 1 ? 0 : (total - 1 - rowIdx) / (total - 1);
    const startAt = exitDuration * 0.46 * bottomToTopRatio;
    const duration = exitDuration * (0.36 + 0.18 * bottomToTopRatio);

    tl.fromTo(rowEls, from, { ...to, duration, ease }, startAt);
  });
}

