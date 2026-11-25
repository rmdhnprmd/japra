import { MQ } from "./tokens";

const DEFAULT_VIEWPORT_HEIGHT = 800;
/** Height delta threshold (px) below which touch height shifts are treated as mobile URL-bar chrome. */
export const MOBILE_TOOLBAR_HEIGHT_DELTA_PX = 160;

let cachedWidth = 0;
let cachedHeight = 0;
let cachedSvh = 0;
let svhProbeEl: HTMLDivElement | null = null;

function isTouchDevice(): boolean {
  return typeof window !== "undefined" && window.matchMedia(MQ.touch).matches;
}

function measureCssSvhPx(): number | null {
  if (typeof document === "undefined") return null;
  if (typeof CSS !== "undefined" && typeof CSS.supports === "function" && !CSS.supports("height", "100svh")) {
    return null;
  }

  const host = document.documentElement ?? document.body;
  if (!host) return null;

  if (!svhProbeEl || !svhProbeEl.isConnected) {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none;overflow:hidden;z-index:-1;contain:strict;";
    host.appendChild(el);
    svhProbeEl = el;
  }

  const measured = Math.round(svhProbeEl.getBoundingClientRect().height || svhProbeEl.offsetHeight);
  return measured > 0 ? measured : null;
}

/**
 * Returns a mobile-stable viewport height aligned with CSS `svh`.
 * On desktop/non-touch viewports this matches `window.innerHeight`.
 * On touch devices it reads CSS `100svh` (cached across toolbar-only height shifts)
 * so Chrome/Arc Mobile address-bar animations never shift GSAP pins or layout metrics.
 */
export function getStableViewportHeight(fallback = DEFAULT_VIEWPORT_HEIGHT): number {
  if (typeof window === "undefined") return fallback;

  const w = window.innerWidth;
  const h = window.innerHeight || fallback;
  if (!isTouchDevice()) {
    cachedWidth = w;
    cachedHeight = h;
    cachedSvh = h;
    return h;
  }

  const widthChanged = w !== cachedWidth;
  const majorHeightChanged = Math.abs(h - cachedHeight) > MOBILE_TOOLBAR_HEIGHT_DELTA_PX;
  if (cachedSvh <= 0 || widthChanged || majorHeightChanged) {
    cachedWidth = w;
    cachedHeight = h;
    cachedSvh = measureCssSvhPx() ?? h;
  }

  return cachedSvh;
}

/**
 * Creates a `window.resize` filter that ignores mobile browser URL-bar height
 * changes on touch devices while still reacting to width or orientation changes.
 */
export function createViewportResizeFilter(): () => boolean {
  let lastW = typeof window !== "undefined" ? window.innerWidth : 0;
  let lastH = typeof window !== "undefined" ? window.innerHeight : 0;

  return () => {
    if (typeof window === "undefined") return false;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const heightChanged = !isTouchDevice()
      ? h !== lastH
      : Math.abs(h - lastH) > MOBILE_TOOLBAR_HEIGHT_DELTA_PX;

    if (w !== lastW || heightChanged) {
      lastW = w;
      lastH = h;
      return true;
    }

    return false;
  };
}

