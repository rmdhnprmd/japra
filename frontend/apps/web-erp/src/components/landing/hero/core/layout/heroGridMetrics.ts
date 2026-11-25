import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import { MIN_VIEWPORT_DIM_PX, type BridgeFrameLayout } from "./bridgeLayoutTypes";

export type HeroBottomSplit =
  | { mode: "none" }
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

const FALLBACK_BOTTOM_DIVIDER_OFFSET_PX = 96;

function measureHeroBounds(
  heroSection: HTMLElement | null,
  originX: number,
  originY: number,
  svgWidth: number,
  svgHeight: number,
  layout: BridgeFrameLayout,
) {
  const headlineEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="headline"]') ?? null;
  const subheadEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="subhead"]') ?? null;
  const ctaEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="cta"]') ?? null;

  if (!headlineEl || !subheadEl || !ctaEl) {
    const heroBottom = svgHeight - layout.outerGapPx - 0.5;
    return {
      heroLeft: layout.outerGapPx + 0.5,
      heroTop: layout.navBottomPx + 0.5,
      heroRight: svgWidth - layout.outerGapPx - 0.5,
      heroBottom,
      yBotDiv: heroBottom - FALLBACK_BOTTOM_DIVIDER_OFFSET_PX,
    };
  }

  const headlineRect = headlineEl.getBoundingClientRect();
  const subheadRect = subheadEl.getBoundingClientRect();
  const ctaRect = ctaEl.getBoundingClientRect();

  return {
    heroLeft: headlineRect.left - originX + 0.5,
    heroTop: headlineRect.top - originY + 0.5,
    heroRight: headlineRect.right - originX - 0.5,
    heroBottom: Math.max(subheadRect.bottom, ctaRect.bottom) - originY - 0.5,
    yBotDiv: headlineRect.bottom - originY - 0.5,
  };
}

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
  const svgWidth = Math.max(MIN_VIEWPORT_DIM_PX, Math.round(viewportRect?.width || layout.viewportWidth));
  const svgHeight = Math.max(MIN_VIEWPORT_DIM_PX, Math.round(viewportRect?.height || layout.viewportHeight));

  const heroBounds = measureHeroBounds(heroSection, originX, originY, svgWidth, svgHeight, layout);

  return {
    svgWidth,
    svgHeight,
    ...heroBounds,
    bottomSplit: { mode: "none" },
    compactLeft: layout.centerXPx - layout.compactW * 0.5,
    compactTop: layout.centerYPx - layout.compactH * 0.5,
    compactRight: layout.centerXPx + layout.compactW * 0.5,
    compactBottom: layout.centerYPx + layout.compactH * 0.5,
    showCornerDots: layout.viewportWidth >= MOBILE_BREAKPOINT_PX,
  };
}
