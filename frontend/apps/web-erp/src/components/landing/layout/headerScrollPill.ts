import { MQ } from "../motion/tokens";
import { createViewportResizeFilter } from "../motion/viewport";

const SCROLL_BACKDROP_PX = 24;
const DIRECTION_DELTA_PX = 8;
const HERO_HIDE_RATIO = 0.5;

function measureHideThresholdPx(): number {
  const hero = document.getElementById("hero-section");
  const baseHeight =
    hero && hero.offsetHeight > 0 ? hero.offsetHeight : window.innerHeight;
  return baseHeight * HERO_HIDE_RATIO;
}

/**
 * Mounts the GPU-composited full-width navbar scroll & headroom controller.
 * - Sets `data-nav-scrolled="true"` once `scrollY >= 24px`.
 * - After scrolling past 50% of `#hero-section` (or `50vh` on non-hero routes),
 *   sets `data-nav-hidden="true"` on downward scroll and reveals on upward scroll.
 */
export function mountHeaderScrollController(
  header: HTMLElement,
  isMenuLocked: () => boolean,
): () => void {
  const reduceMq = window.matchMedia(MQ.reduce);
  const shouldHandleResize = createViewportResizeFilter();

  let hideThresholdPx = measureHideThresholdPx();
  let lastY = Math.max(0, window.scrollY);
  let lastDir: 1 | -1 | 0 = 0;
  let deltaAccum = 0;
  let isScrolled = false;
  let isHidden = false;

  const setScrolled = (next: boolean) => {
    if (next === isScrolled) return;
    isScrolled = next;
    if (next) {
      header.setAttribute("data-nav-scrolled", "true");
    } else {
      header.removeAttribute("data-nav-scrolled");
    }
  };

  const setHidden = (next: boolean) => {
    if (next === isHidden) return;
    isHidden = next;
    if (next) {
      header.setAttribute("data-nav-hidden", "true");
      header.setAttribute("inert", "");
    } else {
      header.removeAttribute("data-nav-hidden");
      header.removeAttribute("inert");
    }
  };

  const syncScroll = () => {
    const y = Math.max(0, window.scrollY);
    setScrolled(y >= SCROLL_BACKDROP_PX);

    const locked =
      reduceMq.matches ||
      isMenuLocked() ||
      header.contains(document.activeElement);

    if (locked || y <= hideThresholdPx) {
      deltaAccum = 0;
      lastDir = 0;
      lastY = y;
      setHidden(false);
      return;
    }

    const dy = y - lastY;
    lastY = y;
    if (dy === 0) return;

    const dir: 1 | -1 = dy > 0 ? 1 : -1;
    if (dir !== lastDir) {
      lastDir = dir;
      deltaAccum = 0;
    }
    deltaAccum += Math.abs(dy);

    if (dir > 0 && deltaAccum >= DIRECTION_DELTA_PX) {
      setHidden(true);
      deltaAccum = 0;
    } else if (dir < 0 && deltaAccum >= DIRECTION_DELTA_PX) {
      setHidden(false);
      deltaAccum = 0;
    }
  };

  const onResize = () => {
    if (!shouldHandleResize()) return;
    hideThresholdPx = measureHideThresholdPx();
    syncScroll();
  };

  const onFocusIn = () => {
    if (isHidden) {
      deltaAccum = 0;
      lastDir = 0;
      setHidden(false);
    }
  };

  const onReduceChange = () => {
    if (reduceMq.matches) {
      setHidden(false);
    }
  };

  syncScroll();

  window.addEventListener("scroll", syncScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  header.addEventListener("focusin", onFocusIn);
  reduceMq.addEventListener("change", onReduceChange);

  return () => {
    window.removeEventListener("scroll", syncScroll);
    window.removeEventListener("resize", onResize);
    header.removeEventListener("focusin", onFocusIn);
    reduceMq.removeEventListener("change", onReduceChange);
    header.removeAttribute("data-nav-scrolled");
    header.removeAttribute("data-nav-hidden");
    header.removeAttribute("inert");
  };
}
