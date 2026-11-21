import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import type { BridgeFrameLayout } from "./bridgeFrameLayout";

export type HeroBottomSplit =
  | { mode: "vertical"; splitX: number }
  | { mode: "horizontal"; splitY: number };

export type HeroGridMetrics = {
  svgWidth: number;
  svgHeight: number;
  heroLeft: number;
  heroTop: number;
  heroRight: number;
  heroBottom: number;
  yBotDiv: number;
  bottomSplit: HeroBottomSplit;
  compactLeft: number;
  compactTop: number;
  compactRight: number;
  compactBottom: number;
  showCornerDots: boolean;
};

/**
 * Measures the live Hero blueprint cell seams in `.bridge-viewport` pixel space alongside
 * the compact Phase 2 `CornerFrame` bounds. Call BEFORE writing layout attributes or styles.
 */
export function measureHeroGridMetrics(
  heroSection: HTMLElement | null,
  viewportEl: HTMLElement | null,
  layout: BridgeFrameLayout,
): HeroGridMetrics {
  const viewportRect = viewportEl?.getBoundingClientRect() ?? null;
  const originX = viewportRect ? viewportRect.left : 0;
  const originY = viewportRect ? viewportRect.top : 0;
  const svgWidth = Math.max(300, Math.round(viewportRect?.width || layout.viewportWidth));
  const svgHeight = Math.max(300, Math.round(viewportRect?.height || layout.viewportHeight));

  const compactLeft = layout.centerXPx - layout.compactW * 0.5;
  const compactRight = layout.centerXPx + layout.compactW * 0.5;
  const compactTop = layout.centerYPx - layout.compactH * 0.5;
  const compactBottom = layout.centerYPx + layout.compactH * 0.5;
  const showCornerDots = layout.viewportWidth >= MOBILE_BREAKPOINT_PX;

  const headlineEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="headline"]') ?? null;
  const subheadEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="subhead"]') ?? null;
  const ctaEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="cta"]') ?? null;

  if (!headlineEl || !subheadEl || !ctaEl) {
    const heroLeft = layout.outerGapPx + 0.5;
    const heroRight = svgWidth - layout.outerGapPx - 0.5;
    const heroTop = layout.navBottomPx + 0.5;
    const heroBottom = svgHeight - layout.outerGapPx - 0.5;
    return {
      svgWidth,
      svgHeight,
      heroLeft,
      heroTop,
      heroRight,
      heroBottom,
      yBotDiv: heroBottom - 96,
      bottomSplit: { mode: "vertical", splitX: (heroLeft + heroRight) * 0.5 },
      compactLeft,
      compactTop,
      compactRight,
      compactBottom,
      showCornerDots,
    };
  }

  const headlineRect = headlineEl.getBoundingClientRect();
  const subheadRect = subheadEl.getBoundingClientRect();
  const ctaRect = ctaEl.getBoundingClientRect();

  const heroLeft = headlineRect.left - originX + 0.5;
  const heroRight = headlineRect.right - originX - 0.5;
  const heroTop = headlineRect.top - originY + 0.5;
  const heroBottom = Math.max(subheadRect.bottom, ctaRect.bottom) - originY - 0.5;
  const yBotDiv = headlineRect.bottom - originY - 0.5;

  const isHorizontalColumns = ctaRect.left >= subheadRect.right - 2;
  const bottomSplit: HeroBottomSplit = isHorizontalColumns
    ? { mode: "vertical", splitX: subheadRect.right - originX - 0.5 }
    : { mode: "horizontal", splitY: subheadRect.bottom - originY - 0.5 };

  return {
    svgWidth,
    svgHeight,
    heroLeft,
    heroTop,
    heroRight,
    heroBottom,
    yBotDiv,
    bottomSplit,
    compactLeft,
    compactTop,
    compactRight,
    compactBottom,
    showCornerDots,
  };
}

