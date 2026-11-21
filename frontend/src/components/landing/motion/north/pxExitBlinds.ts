import { createLatch } from "../dom-latch";
import { ARCH_PIN, MQ } from "../tokens";
import { getStableViewportHeight } from "../viewport";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];
type ScrollTriggerInstance = ReturnType<ScrollTriggerClass["create"]>;

type ExitBlindsTargets = {
  portal: HTMLElement;
  frame: HTMLElement;
};

const EXIT_SLAT_COUNT = 10;
const EXIT_SLAT_DURATION = 0.9;
const EXIT_SLAT_STAGGER = 0.04;
const EXIT_TOTAL_TIMELINE =
  EXIT_SLAT_DURATION + (EXIT_SLAT_COUNT - 1) * EXIT_SLAT_STAGGER;
const EXIT_REVEAL_ATTR = "data-exit-reveal-ready";
const ARCH_STEPS_FRACTION =
  ARCH_PIN.stepsVh / (ARCH_PIN.stepsVh + ARCH_PIN.exitRevealVh);

function buildExitBlindsClipPath(
  frameH: number,
  vh: number,
  localTop: number,
  progress: number,
): { clipPath: string; topSlatOpen: number } {
  const slatH = vh / EXIT_SLAT_COUNT;
  const timelinePos = progress * EXIT_TOTAL_TIMELINE;

  const bands: Array<[number, number]> = [];
  let topSlatOpen = 0;
  for (let i = 0; i < EXIT_SLAT_COUNT; i++) {
    const delay = (EXIT_SLAT_COUNT - 1 - i) * EXIT_SLAT_STAGGER;
    const open = Math.max(0, Math.min(1, (timelinePos - delay) / EXIT_SLAT_DURATION));
    if (i === 0) topSlatOpen = open;

    const remain = 1 - open;
    const slatTop = localTop + i * slatH;
    const visBot = Math.min(frameH, slatTop + remain * slatH);
    if (visBot - slatTop > 0.5) {
      const prev = bands[bands.length - 1];
      if (prev && Math.abs(prev[1] - slatTop) < 0.5) {
        prev[1] = visBot;
      } else {
        bands.push([slatTop, visBot]);
      }
    }
  }

  if (bands.length === 0) {
    return { clipPath: "inset(0 0 100% 0)", topSlatOpen: 1 };
  }

  const pts: string[] = [];
  for (const [top, bot] of bands) {
    const t = top.toFixed(1);
    const b = bot.toFixed(1);
    pts.push(`100% ${t}px`, `0% ${t}px`, `0% ${b}px`, `100% ${b}px`);
  }

  return { clipPath: `polygon(${pts.join(", ")})`, topSlatOpen };
}

function getDesktopExitBounds(
  ScrollTrigger: ScrollTriggerClass,
  frame: HTMLElement,
): { start: number; end: number } {
  const archPinEl = document.getElementById("architecture-pin");
  const archPinTrigger = archPinEl
    ? ScrollTrigger.getAll().find((t) => t.pin === archPinEl && t.end > 0)
    : undefined;
  if (archPinTrigger) {
    const start =
      archPinTrigger.start +
      (archPinTrigger.end - archPinTrigger.start) * ARCH_STEPS_FRACTION;
    return { start, end: archPinTrigger.end };
  }
  const vh = getStableViewportHeight(900);
  const frameBottomDoc = frame.getBoundingClientRect().bottom + window.scrollY;
  const start = Math.max(0, frameBottomDoc - vh);
  const end = Math.max(
    start + 120,
    frameBottomDoc - vh * (ARCH_PIN.desktopOverlapSvhs / 100),
  );
  return { start, end };
}

/**
 * Sets up the slatted exit-blinds clip-path reveal on `[data-north-portal-frame]`
 * as the page transitions from `#architecture` into `#explainer`.
 */
export function setupExitBlindsReveal(
  gsap: GsapInstance,
  ScrollTrigger: ScrollTriggerClass,
  { portal, frame }: ExitBlindsTargets,
  isTouchDevice: boolean,
  syncNavTone: () => void,
  onExitNavUncovered: (uncovered: boolean) => void,
): () => void {
  document.documentElement.setAttribute(EXIT_REVEAL_ATTR, "true");

  const syncExitAnim = createLatch<boolean>((active) => {
    frame.toggleAttribute("data-exit-anim", active);
  }, false);

  const renderExitBlinds = (
    progress: number,
    frameH: number,
    vh: number,
    localTop: number,
  ) => {
    const p = Math.max(0, Math.min(1, progress));
    syncExitAnim(p > 0 && p < 1);

    if (p <= 0) {
      frame.style.clipPath = "";
      frame.style.pointerEvents = "";
      onExitNavUncovered(false);
      return;
    }

    if (p >= 1) {
      frame.style.clipPath = "inset(0 0 100% 0)";
      frame.style.pointerEvents = "none";
      onExitNavUncovered(true);
      return;
    }

    const { clipPath, topSlatOpen } = buildExitBlindsClipPath(
      frameH,
      vh,
      localTop,
      p,
    );
    frame.style.clipPath = clipPath;
    frame.style.pointerEvents = "";
    onExitNavUncovered(topSlatOpen >= 0.5);
  };

  const exitMm = gsap.matchMedia();

  exitMm.add(`${MQ.desktop} and (min-height: 520px)`, () => {
    let cachedFrameH = frame.offsetHeight;
    let cachedVh = getStableViewportHeight(900);
    let cachedFrameDocTop = frame.getBoundingClientRect().top + window.scrollY;

    const syncDesktopFrameMetrics = () => {
      const rect = frame.getBoundingClientRect();
      cachedFrameH = frame.offsetHeight || rect.height;
      cachedVh = getStableViewportHeight(900);
      cachedFrameDocTop = rect.top + window.scrollY;
    };

    const renderDesktopExit = (self: ScrollTriggerInstance) => {
      const localTop = Math.max(0, self.scroll() - cachedFrameDocTop);
      renderExitBlinds(self.progress, cachedFrameH, cachedVh, localTop);
    };

    const exitTrigger = ScrollTrigger.create({
      trigger: frame,
      start: () => getDesktopExitBounds(ScrollTrigger, frame).start,
      end: () => getDesktopExitBounds(ScrollTrigger, frame).end,
      scrub: true,
      invalidateOnRefresh: true,
      refreshPriority: 0,
      onUpdate: (self) => {
        renderDesktopExit(self);
        syncNavTone();
      },
      onRefresh: (self) => {
        syncDesktopFrameMetrics();
        renderDesktopExit(self);
        syncNavTone();
      },
    });

    // Re-sync after `[data-seam-pin]` applies `_subPinOffset` for nested `#architecture-pin`.
    let refreshingSingle = false;
    const onPostRefresh = () => {
      if (refreshingSingle) return;
      refreshingSingle = true;
      try {
        exitTrigger.refresh();
        exitTrigger.update();
        syncDesktopFrameMetrics();
        renderDesktopExit(exitTrigger);
        syncNavTone();
      } finally {
        refreshingSingle = false;
      }
    };

    ScrollTrigger.addEventListener("refresh", onPostRefresh);
    onPostRefresh();

    return () => {
      ScrollTrigger.removeEventListener("refresh", onPostRefresh);
      exitTrigger.kill();
      renderExitBlinds(0, cachedFrameH, cachedVh, 0);
      syncNavTone();
    };
  });

  exitMm.add(`${MQ.mobileAndTablet} and (min-height: 520px)`, () => {
    let cachedFrameH = frame.offsetHeight;
    let cachedVh = getStableViewportHeight(900);
    let cachedLocalTop = Math.max(0, cachedFrameH - cachedVh);

    const syncMobileFrameMetrics = (self: ScrollTriggerInstance) => {
      const rect = frame.getBoundingClientRect();
      cachedFrameH = frame.offsetHeight || rect.height;
      cachedVh = getStableViewportHeight(900);
      cachedLocalTop = self.isActive
        ? Math.max(0, -rect.top)
        : Math.max(0, self.start - (rect.top + window.scrollY));
    };

    // Pin `[data-north-portal]` once its bottom reaches viewport bottom so `#architecture`
    // opens cleanly in place while `#explainer` rises behind it instead of clashing mid-scroll.
    const mobileExitTrigger = ScrollTrigger.create({
      trigger: portal,
      start: () => `bottom ${getStableViewportHeight(900)}px`,
      end: () => `+=${Math.round(getStableViewportHeight(900) * ARCH_PIN.mobileExitRevealVh)}`,
      pin: true,
      pinType: isTouchDevice ? "fixed" : "transform",
      pinSpacing: true,
      anticipatePin: 1,
      scrub: true,
      invalidateOnRefresh: true,
      refreshPriority: 0.9,
      onUpdate: (self) => {
        renderExitBlinds(self.progress, cachedFrameH, cachedVh, cachedLocalTop);
        syncNavTone();
      },
      onRefresh: (self) => {
        syncMobileFrameMetrics(self);
        renderExitBlinds(self.progress, cachedFrameH, cachedVh, cachedLocalTop);
        syncNavTone();
      },
    });

    syncMobileFrameMetrics(mobileExitTrigger);

    return () => {
      mobileExitTrigger.kill();
      renderExitBlinds(0, cachedFrameH, cachedVh, 0);
      syncNavTone();
    };
  });

  return () => {
    exitMm.revert();
    document.documentElement.removeAttribute(EXIT_REVEAL_ATTR);
    frame.removeAttribute("data-exit-anim");
    frame.style.clipPath = "";
    frame.style.pointerEvents = "";
    onExitNavUncovered(false);
  };
}

