import { createLatch } from "../dom-latch";
import { createViewportResizeFilter, getStableViewportHeight } from "../viewport";
import {
  isCurtainCoveringNav,
  isRectCoveringProbe,
  isRectInCurtainBand,
  NAV_COVER_TOP_Y,
  NAV_PROBE_Y,
  setNavToneLight,
} from "./navToneGeometry";

export { isCurtainCoveringNav, isRectCoveringProbe, setNavToneLight } from "./navToneGeometry";

type NavProbeObserver = {
  isCovering: (el: HTMLElement) => boolean;
  isCurtainInBand: () => boolean;
  refresh: () => void;
  cleanup: () => void;
};

function mountScrollFallbackObserver(
  active: Set<HTMLElement>,
  seedFromRects: () => void,
  isCurtainInBand: () => boolean,
  onChange: () => void,
): NavProbeObserver {
  const sync = () => {
    seedFromRects();
    onChange();
  };
  seedFromRects();
  window.addEventListener("scroll", sync, { passive: true });
  window.addEventListener("resize", sync, { passive: true });
  return {
    isCovering: (el) => active.has(el),
    isCurtainInBand,
    refresh: seedFromRects,
    cleanup: () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      active.clear();
    },
  };
}

/**
 * Observes elements against a 1px horizontal probe band at `NAV_PROBE_Y` via
 * `IntersectionObserver`, eliminating per-scroll `getBoundingClientRect()` reads.
 * When `curtain` is provided, also tracks whether it intersects the `[NAV_COVER_TOP_Y, NAV_PROBE_Y]`
 * band so `isCurtainCoveringNav` is skipped everywhere else on the page.
 */
export function mountNavProbeObserver(
  targets: HTMLElement[],
  onChange: () => void,
  curtain?: HTMLElement | null,
): NavProbeObserver {
  if (targets.length === 0 && !curtain) {
    return {
      isCovering: () => false,
      isCurtainInBand: () => false,
      refresh: () => {},
      cleanup: () => {},
    };
  }

  const active = new Set<HTMLElement>();
  let curtainInBand = false;
  const seedFromRects = () => {
    active.clear();
    for (const el of targets) {
      if (isRectCoveringProbe(el)) active.add(el);
    }
    curtainInBand = curtain ? isRectInCurtainBand(curtain) : false;
  };

  if (typeof IntersectionObserver === "undefined") {
    return mountScrollFallbackObserver(
      active,
      seedFromRects,
      () => curtainInBand,
      onChange,
    );
  }

  const shouldHandleResize = createViewportResizeFilter();
  let lastVh = getStableViewportHeight();
  let observer: IntersectionObserver | null = null;
  let curtainObserver: IntersectionObserver | null = null;

  const createObserver = (vh: number) => {
    observer?.disconnect();
    curtainObserver?.disconnect();

    if (targets.length > 0) {
      const bottomInset = Math.max(0, vh - NAV_PROBE_Y - 1);
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const target = entry.target as HTMLElement;
            if (entry.isIntersecting) active.add(target);
            else active.delete(target);
          }
          onChange();
        },
        {
          rootMargin: `-${NAV_PROBE_Y}px 0px -${bottomInset}px 0px`,
          threshold: 0,
        },
      );
      for (const el of targets) observer.observe(el);
    }

    if (curtain) {
      const curtainBottomInset = Math.max(0, vh - NAV_PROBE_Y);
      curtainObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          curtainInBand = entry.isIntersecting;
          onChange();
        },
        {
          rootMargin: `-${NAV_COVER_TOP_Y}px 0px -${curtainBottomInset}px 0px`,
          threshold: 0,
        },
      );
      curtainObserver.observe(curtain);
    }
  };

  seedFromRects();
  createObserver(lastVh);

  const onResize = () => {
    if (!shouldHandleResize()) return;
    const vh = getStableViewportHeight();
    seedFromRects();
    if (vh !== lastVh) {
      lastVh = vh;
      createObserver(vh);
    }
    onChange();
  };

  window.addEventListener("resize", onResize, { passive: true });

  return {
    isCovering: (el) => active.has(el),
    isCurtainInBand: () => curtainInBand,
    refresh: seedFromRects,
    cleanup: () => {
      window.removeEventListener("resize", onResize);
      observer?.disconnect();
      observer = null;
      curtainObserver?.disconnect();
      curtainObserver = null;
      active.clear();
      curtainInBand = false;
    },
  };
}

export function mountZoneNavTone(targets: HTMLElement[]): () => void {
  if (targets.length === 0) {
    setNavToneLight(false);
    return () => {};
  }

  const applyLight = createLatch<boolean>(setNavToneLight);
  const sync = () => {
    applyLight(targets.some((el) => probe.isCovering(el)));
  };
  const probe = mountNavProbeObserver(targets, sync);
  sync();

  return () => {
    probe.cleanup();
    setNavToneLight(false);
  };
}

type NavToneSyncOptions = {
  frame: HTMLElement | null;
  curtain: HTMLElement | null;
  curtainBars: HTMLElement[];
  lightZones: HTMLElement[];
  getScaleY: (bar: HTMLElement) => number;
  isCoveringProbe?: (el: HTMLElement) => boolean;
  isCurtainInBand?: () => boolean;
  isExitUncovered?: () => boolean;
};

export function createNavToneSync({
  frame,
  curtain,
  curtainBars,
  lightZones,
  getScaleY,
  isCoveringProbe = isRectCoveringProbe,
  isCurtainInBand,
  isExitUncovered,
}: NavToneSyncOptions): () => void {
  const applyLight = createLatch<boolean>(setNavToneLight);

  return () => {
    const frameIsLight =
      (frame ? isCoveringProbe(frame) : false) && !(isExitUncovered?.() ?? false);

    const curtainShouldCheck = Boolean(curtain) && (isCurtainInBand ? isCurtainInBand() : true);

    const isLight =
      frameIsLight ||
      (curtainShouldCheck && curtain
        ? isCurtainCoveringNav(curtain, curtainBars, frame, getScaleY)
        : false) ||
      lightZones.some((zone) => isCoveringProbe(zone));

    applyLight(isLight);
  };
}
