export type SeamTargets = {
  pinEl: HTMLElement | null;
  modulesEl: HTMLElement | null;
  modulesClipEl: HTMLElement | null;
  archEl: HTMLElement | null;
  archClipEl: HTMLElement | null;
  chromeEl: HTMLElement | null;
};

export type ClipBounds = {
  top: number;
  bottom: number;
};

export type SeamMetrics = {
  pinW: number;
  vh: number;
  modulesH: number;
  modulesBounds: ClipBounds;
  archBounds: ClipBounds;
  bpLeft: number;
  bpRight: number;
  bpBottom: number;
  headerClearance: number;
  archFrameTop: number;
  archFrameBottom: number;
  leadDist: number;
  pinDist: number;
};

export type FrameRect = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function measureBlueprintFrameBounds(
  containerEl: HTMLElement,
  pinEl: HTMLElement,
): { left: number; right: number } {
  const pinRect = pinEl.getBoundingClientRect();
  const cRect = containerEl.getBoundingClientRect();
  const styles = window.getComputedStyle(containerEl);
  const padLeft = parseFloat(styles.paddingLeft) || 0;
  const padRight = parseFloat(styles.paddingRight) || 0;
  const left = Math.max(0, cRect.left - pinRect.left + padLeft);
  const right = Math.min(pinRect.width, cRect.right - pinRect.left - padRight);
  return {
    left,
    right: Math.max(left + 32, right),
  };
}

function getOffsetTopWithin(el: HTMLElement, ancestor: HTMLElement): number {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== ancestor) {
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  if (cur === ancestor) {
    return top;
  }
  return el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
}

export function computeClipPath(rect: FrameRect, bounds: ClipBounds, pinW: number): string {
  const topInset = Math.max(0, rect.top - bounds.top);
  const rightInset = Math.max(0, pinW - rect.right);
  const bottomInset = Math.max(0, bounds.bottom - rect.bottom);
  const leftInset = Math.max(0, rect.left);
  return `inset(${topInset.toFixed(1)}px ${rightInset.toFixed(1)}px ${bottomInset.toFixed(1)}px ${leftInset.toFixed(1)}px)`;
}

/**
 * Measures DOM geometry for the `#modules` -> `#architecture` blueprint seam
 * transition relative to `[data-seam-pin]`.
 */
export function measureSeamMetrics(
  pinEl: HTMLElement,
  modulesEl: HTMLElement,
  modulesClipEl: HTMLElement,
  archClipEl: HTMLElement,
  isDesktop: boolean,
  viewportH: number,
): SeamMetrics {
  const vh = viewportH || 900;
  const pinW = pinEl.clientWidth || window.innerWidth;
  const modulesH = modulesEl.offsetHeight;
  const chromeTopInPin = Math.max(0, modulesH - vh);

  const modulesClipTop = getOffsetTopWithin(modulesClipEl, pinEl) - chromeTopInPin;
  const modulesBounds: ClipBounds = {
    top: modulesClipTop,
    bottom: modulesClipTop + modulesClipEl.offsetHeight,
  };

  const archClipTop = getOffsetTopWithin(archClipEl, pinEl) - chromeTopInPin;
  const archBounds: ClipBounds = {
    top: archClipTop,
    bottom: archClipTop + archClipEl.offsetHeight,
  };

  const modulesContainer =
    modulesEl.querySelector<HTMLElement>(".bp-container") ?? modulesEl;
  const { left: bpLeft, right: bpRight } = measureBlueprintFrameBounds(
    modulesContainer,
    pinEl,
  );
  const modulesPadBottom =
    modulesContainer !== modulesEl
      ? parseFloat(window.getComputedStyle(modulesContainer).paddingBottom) || 0
      : 0;

  const headerBar =
    document.querySelector<HTMLElement>('[data-intro="header"] .nav-inner') ??
    document.querySelector<HTMLElement>('[data-intro="header"]');
  const headerBottom = headerBar
    ? Math.round(headerBar.getBoundingClientRect().bottom)
    : isDesktop
      ? 72
      : 76;
  const headerClearance = Math.min(Math.round(vh * 0.22), headerBottom + 12);
  const bpBottom = Math.max(
    headerClearance + 32,
    Math.round(vh - modulesPadBottom - 1),
  );

  const archContainer = archClipEl.querySelector<HTMLElement>(".bp-container");
  const archPinEl = archClipEl.querySelector<HTMLElement>("#architecture-pin");
  const archContainerTop = archContainer
    ? Math.round(getOffsetTopWithin(archContainer, pinEl) - chromeTopInPin)
    : Math.round(archBounds.top);
  // Measure `#architecture-pin` directly so GSAP's `.pin-spacer` padding inside
  // `archClipEl` does not stretch the seam chrome below the blueprint grid.
  const archContentBottom = archPinEl
    ? archContainerTop + archPinEl.offsetHeight
    : archBounds.bottom;
  // Align Phase 4 chrome directly to `#architecture`'s top border so the handover at 100% has zero jump.
  const archFrameTop = Math.max(0, archContainerTop);
  const archFrameBottom = Math.max(
    archFrameTop + 32,
    Math.min(vh - 1, Math.round(archContentBottom - 1)),
  );

  const leadDist = Math.round(vh * (isDesktop ? 0.34 : 0.28));
  const pinDist = Math.round(vh * (isDesktop ? 1.35 : 0.95));

  return {
    pinW,
    vh,
    modulesH,
    modulesBounds,
    archBounds,
    bpLeft,
    bpRight,
    bpBottom,
    headerClearance,
    archFrameTop,
    archFrameBottom,
    leadDist,
    pinDist,
  };
}

