import { getModulesDeckLayout } from "../../sections/modules/useModulesStickyDeck";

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
  mod1AnchorTop: number;
  mod1UnstuckTopAtPin: number;
  modulesFrameTop: number;
  stickyTops: number[];
  stickyFreezeDeltas: number[];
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

  const stackEl = modulesClipEl.querySelector<HTMLElement>("[data-modules-stack]");
  const stackItems = stackEl ? (Array.from(stackEl.children) as HTMLElement[]) : [];
  const stackCount = stackItems.length;
  const firstItem = stackItems[0] ?? null;
  const lastItem = stackCount > 0 ? stackItems[stackCount - 1] : null;
  const { anchorTop: defaultAnchorTop, step: defaultStep } = getModulesDeckLayout(
    vh,
    window.innerWidth < 768,
  );
  const parsedAnchorTop = firstItem ? parseFloat(firstItem.style.top) : Number.NaN;
  const mod1AnchorTop =
    firstItem && !firstItem.hasAttribute("data-seam-frozen") && Number.isFinite(parsedAnchorTop)
      ? parsedAnchorTop
      : defaultAnchorTop;
  const secondItem = stackItems[1] ?? null;
  const parsedSecondTop = secondItem ? parseFloat(secondItem.style.top) : Number.NaN;
  const deckStep =
    secondItem &&
    !secondItem.hasAttribute("data-seam-frozen") &&
    Number.isFinite(parsedSecondTop) &&
    Number.isFinite(parsedAnchorTop)
      ? parsedSecondTop - parsedAnchorTop
      : defaultStep;

  const cardHeights = stackItems.map((item) => {
    const cardEl = (item.firstElementChild as HTMLElement | null) ?? item;
    const rectH = cardEl.getBoundingClientRect().height;
    return rectH > 0 ? rectH : cardEl.offsetHeight;
  });

  const lastCardTopInPin = lastItem ? getOffsetTopWithin(lastItem, pinEl) : 0;
  const lastCardH = stackCount > 0 ? cardHeights[stackCount - 1] : 0;
  const lastCardBottomAtPin = lastItem
    ? lastCardTopInPin + lastCardH - chromeTopInPin
    : vh - modulesPadBottom;

  // Reconstruct each card's unstuck flow top backward from non-sticky MOD_06 so
  // sticky offsets never skew the measurement. Consecutive cards advance by (cardH - 1).
  const flowTopInPin = new Array<number>(stackCount);
  if (stackCount > 0) {
    flowTopInPin[stackCount - 1] = lastCardTopInPin;
    for (let i = stackCount - 2; i >= 0; i--) {
      flowTopInPin[i] = flowTopInPin[i + 1] - (cardHeights[i] - 1);
    }
  }

  const stickyTops: number[] = [];
  const stickyFreezeDeltas: number[] = [];
  let mod1UnstuckTopAtPin = mod1AnchorTop;
  let mod1PinnedTop = mod1AnchorTop;

  for (let i = 0; i < stackCount - 1; i++) {
    const item = stackItems[i];
    const parsedTop = parseFloat(item.style.top);
    const stickyTop =
      !item.hasAttribute("data-seam-frozen") && Number.isFinite(parsedTop)
        ? parsedTop
        : defaultAnchorTop + i * defaultStep;
    const naturalVpTop = flowTopInPin[i] - chromeTopInPin;
    // Sticky items span down to MOD_06's bottom without negative margin-bottom, so each
    // unsticks once MOD_06 reaches anchorTop + (stackCount - 1) * deckStep.
    const lastCardTopAtPin = lastCardBottomAtPin - lastCardH;
    const unstuckTop = lastCardTopAtPin - (stackCount - 1 - i) * deckStep;
    const pinnedVpTop = Math.max(naturalVpTop, Math.min(stickyTop, unstuckTop));
    stickyTops.push(stickyTop);
    stickyFreezeDeltas.push(pinnedVpTop - naturalVpTop);
    if (i === 0) {
      mod1UnstuckTopAtPin = unstuckTop;
      mod1PinnedTop = pinnedVpTop;
    }
  }

  // Start the shrink frame directly on MOD_01's actual visible top border at pin start.
  const modulesFrameTop = Math.round(mod1PinnedTop);

  const bpBottom = Math.max(
    modulesFrameTop + 32,
    Math.round(lastCardBottomAtPin - 1),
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
    Math.min(vh, Math.round(archContentBottom - 1)),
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
    mod1AnchorTop,
    mod1UnstuckTopAtPin,
    modulesFrameTop,
    stickyTops,
    stickyFreezeDeltas,
    archFrameTop,
    archFrameBottom,
    leadDist,
    pinDist,
  };
}

