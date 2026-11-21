export const NAV_PROBE_Y = 40;
export const NAV_COVER_TOP_Y = 14;
const NAV_COVER_BOTTOM_Y = 64;
const NAV_CURTAIN_COVERAGE_THRESHOLD = 0.85;

export function setNavToneLight(isLight: boolean): void {
  const root = document.documentElement;
  if (isLight) {
    root.setAttribute("data-nav-tone", "light");
  } else {
    root.removeAttribute("data-nav-tone");
  }
}

export function isRectCoveringProbe(el: HTMLElement, probeY = NAV_PROBE_Y): boolean {
  const rect = el.getBoundingClientRect();
  return rect.height > 0 && rect.top <= probeY && rect.bottom >= probeY;
}

export function isRectInCurtainBand(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return rect.height > 0 && rect.bottom >= NAV_COVER_TOP_Y && rect.top <= NAV_PROBE_Y;
}

function computeCurtainBandMetrics(
  curtain: HTMLElement,
  curtainBars: HTMLElement[],
  getScaleY: (bar: HTMLElement) => number,
): { bandBottom: number; coveredPx: number } | null {
  if (curtainBars.length === 0) return null;
  const rect = curtain.getBoundingClientRect();
  if (rect.height <= 0) return null;
  if (rect.bottom < NAV_COVER_TOP_Y || rect.top > NAV_PROBE_Y) return null;

  const barCount = curtainBars.length;
  const barHeight = rect.height / barCount;
  // Span at least one bar below NAV_COVER_TOP_Y so single-bar alignments cannot flicker on tall viewports.
  const bandBottom = Math.max(NAV_COVER_BOTTOM_Y, NAV_COVER_TOP_Y + barHeight);
  const firstIdx = Math.min(
    barCount - 1,
    Math.max(0, Math.floor((NAV_COVER_TOP_Y - rect.top) / barHeight)),
  );
  const lastIdx = Math.min(
    barCount - 1,
    Math.max(firstIdx, Math.floor((bandBottom - rect.top) / barHeight)),
  );

  let coveredPx = 0;
  for (let i = firstIdx; i <= lastIdx; i++) {
    const slotTop = rect.top + i * barHeight;
    const slotBottom = slotTop + barHeight;
    const paintedTop = slotBottom - getScaleY(curtainBars[i]) * barHeight;
    const overlapTop = Math.max(NAV_COVER_TOP_Y, paintedTop);
    const overlapBottom = Math.min(bandBottom, slotBottom);
    if (overlapBottom > overlapTop) {
      coveredPx += overlapBottom - overlapTop;
    }
  }

  return { bandBottom, coveredPx };
}

export function isCurtainCoveringNav(
  curtain: HTMLElement,
  curtainBars: HTMLElement[],
  frame: HTMLElement | null,
  getScaleY: (bar: HTMLElement) => number,
): boolean {
  const metrics = computeCurtainBandMetrics(curtain, curtainBars, getScaleY);
  if (!metrics) return false;

  const { bandBottom } = metrics;
  let { coveredPx } = metrics;

  if (frame) {
    const frameRect = frame.getBoundingClientRect();
    if (frameRect.height > 0) {
      const overlapTop = Math.max(NAV_COVER_TOP_Y, frameRect.top);
      const overlapBottom = Math.min(bandBottom, frameRect.bottom);
      if (overlapBottom > overlapTop) {
        coveredPx += overlapBottom - overlapTop;
      }
    }
  }

  return coveredPx / (bandBottom - NAV_COVER_TOP_Y) >= NAV_CURTAIN_COVERAGE_THRESHOLD;
}

