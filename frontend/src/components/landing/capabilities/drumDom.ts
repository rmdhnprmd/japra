import {
  PIN_CENTER_OFFSET,
  PIN_TALL_MARGIN,
  PIN_TOP_OFFSET,
  computeCylinderPose,
  formatTransform,
} from "./cylinderMath";

export type PoseCacheEntry = {
  isVisible: boolean;
  isFocused: boolean;
  isInteractable: boolean;
  zIndex: number;
};

/** Updates a pinned stage overlay using opacity fade on mobile or vertical slide on larger screens. */
export function applyStageOverlay(
  el: HTMLElement,
  reveal: number,
  travelY: number,
  fadeOnly: boolean,
  pointerThreshold: number,
) {
  el.style.visibility = reveal > 0 ? "visible" : "hidden";
  if (fadeOnly) {
    el.style.opacity = reveal.toFixed(3);
    el.style.transform = "translate3d(0, 0, 0)";
  } else {
    const translateY = (1 - reveal) * travelY;
    el.style.opacity = "1";
    el.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`;
  }
  el.style.pointerEvents = reveal > pointerThreshold ? "auto" : "none";
}

/** Applies 3D cylindrical poses to drum buttons while diffing infrequent attribute/style changes. */
export function syncDrumItemPoses(
  itemEls: (HTMLButtonElement | null)[],
  itemsCount: number,
  clampedIndex: number,
  radius: number,
  cache: PoseCacheEntry[],
) {
  for (let i = 0; i < itemsCount; i++) {
    const el = itemEls[i];
    if (!el) continue;

    const offset = i - clampedIndex;
    const pose = computeCylinderPose(offset, radius);
    const prev = cache[i];

    if (!pose.isVisible && prev && !prev.isVisible) {
      continue;
    }

    const isInteractable = pose.isVisible && pose.opacity > 0.08;
    const zIndex = Math.round(20 - Math.abs(offset) * 2);

    el.style.transform = formatTransform(pose);
    el.style.opacity = pose.opacity.toFixed(3);

    if (!prev || prev.zIndex !== zIndex) {
      el.style.zIndex = String(zIndex);
    }
    if (!prev || prev.isFocused !== pose.isFocused) {
      el.style.color = pose.isFocused ? "var(--accent)" : "var(--text)";
      if (pose.isFocused) {
        el.removeAttribute("aria-hidden");
      } else {
        el.setAttribute("aria-hidden", "true");
      }
    }
    if (!prev || prev.isInteractable !== isInteractable) {
      el.style.pointerEvents = isInteractable ? "auto" : "none";
    }

    cache[i] = {
      isVisible: pose.isVisible,
      isFocused: pose.isFocused,
      isInteractable,
      zIndex,
    };
  }
}

/** Moves roving tabindex and aria-current from the previous active drum item to the next. */
export function syncActiveItemA11y(
  itemEls: (HTMLButtonElement | null)[],
  prevIndex: number,
  nextIndex: number,
) {
  const prevBtn = itemEls[prevIndex];
  const nextBtn = itemEls[nextIndex];
  if (prevBtn) {
    prevBtn.tabIndex = -1;
    prevBtn.removeAttribute("aria-current");
  }
  if (nextBtn) {
    nextBtn.tabIndex = 0;
    nextBtn.setAttribute("aria-current", "true");
  }
}

/** Computes vertical slide travel distance for the closing overlay when pinned. */
export function measureClosingTravel(
  pinEl: HTMLElement,
  closingEl: HTMLElement | null,
): number | null {
  if (!closingEl) return null;

  const stageEl = closingEl.parentElement;
  const vh = window.innerHeight;
  const pinHeight = pinEl.offsetHeight;
  const pinTopWhenPinned =
    pinHeight > vh - PIN_TALL_MARGIN ? PIN_TOP_OFFSET : (vh - pinHeight) / 2 + PIN_CENTER_OFFSET;
  const stageOffsetTop = stageEl
    ? stageEl.getBoundingClientRect().top - pinEl.getBoundingClientRect().top
    : 40;

  return Math.max(280, vh - (pinTopWhenPinned + stageOffsetTop + closingEl.offsetTop) + 32);
}

