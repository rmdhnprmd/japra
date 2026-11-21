"use client";

import { useEffect, useRef } from "react";
import { createLatch, toggleBoolAttr } from "../../motion/dom-latch";
import { loadScrollTrigger } from "../../motion/load-gsap";
import { MQ } from "../../motion/tokens";
import { getStableViewportHeight } from "../../motion/viewport";

type StackMetrics = {
  anchorTop: number;
  step: number;
  padBottoms: number[];
  saturnFadeStartY: number;
  saturnFadeEndY: number;
  fadeWholeUpper: boolean;
};

function measureStackMetrics(
  items: HTMLLIElement[],
  upperEl: HTMLElement | null,
  saturnEl: HTMLElement | null,
  viewportH: number,
): StackMetrics | null {
  const count = items.length;
  if (count < 2) return null;

  const isCompactViewport = window.innerWidth < 768;
  // Clear floating pill header (~72px) while exposing MOD_0x badge, title, and mockup header edge.
  const anchorTop = isCompactViewport
    ? Math.round(Math.min(82, Math.max(74, viewportH * 0.09)))
    : Math.round(Math.min(94, Math.max(80, viewportH * 0.1)));
  const step = isCompactViewport
    ? Math.round(Math.min(82, Math.max(72, viewportH * 0.088)))
    : Math.round(Math.min(90, Math.max(76, viewportH * 0.095)));

  const cardHeights = items.map((el) => {
    const cardEl = el.firstElementChild as HTMLElement | null;
    return cardEl ? cardEl.offsetHeight : el.offsetHeight;
  });
  const lastCardH = cardHeights[count - 1];

  // Extend each sticky item's containing box via invisible bottom padding + matching negative
  // margin so MOD_01..MOD_05 all unstick in lockstep when MOD_06 reaches its final stacked slot.
  const padBottoms = cardHeights.map((h, i) => {
    if (i === count - 1) return 0;
    return Math.max(0, Math.round((count - 1 - i) * step + lastCardH - h));
  });

  // Fade out the sticky Saturn banner (or the entire upper block on short viewports) as MOD_01 slides up to anchorTop.
  const saturnFadeEndY = anchorTop + 14;
  let saturnFadeStartY = anchorTop + Math.round(viewportH * 0.24);
  let fadeWholeUpper = false;
  if (upperEl && saturnEl) {
    const upperTopOffset = Math.min(0, Math.round(viewportH - upperEl.offsetHeight));
    fadeWholeUpper = upperTopOffset < 0;
    const saturnStickyBottom = upperTopOffset + saturnEl.offsetTop + saturnEl.offsetHeight;
    saturnFadeStartY = Math.max(saturnFadeStartY, Math.round(saturnStickyBottom));
  }

  return { anchorTop, step, padBottoms, saturnFadeStartY, saturnFadeEndY, fadeWholeUpper };
}

/**
 * Coordinates native CSS `position: sticky` card stacking metrics and the GSAP ScrollTrigger
 * fade-out of the upper Saturn banner / header block as MOD_01 slides into place.
 */
export function useModulesStickyDeck(moduleCount: number) {
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    const items = itemRefs.current
      .slice(0, moduleCount)
      .filter((el): el is HTMLLIElement => Boolean(el));
    if (items.length < 2) return;

    let cancelled = false;
    let mm: gsap.MatchMedia | undefined;

    const upperEl =
      listEl.parentElement?.querySelector<HTMLElement>("[data-modules-upper]") ?? null;
    const saturnEl =
      upperEl?.querySelector<HTMLElement>("[data-modules-saturn]") ?? null;
    const saturnBannerEl =
      saturnEl?.querySelector<HTMLElement>('[data-dither-banner="saturn"]') ?? null;

    const clearStickyStyles = () => {
      for (const item of items) {
        item.style.position = "";
        item.style.top = "";
        item.style.paddingBottom = "";
        item.style.marginBottom = "";
        item.style.pointerEvents = "";
        item.style.transform = "";
      }
      if (upperEl) {
        upperEl.style.removeProperty("--modules-upper-top");
        upperEl.style.opacity = "";
        upperEl.style.visibility = "";
      }
      if (saturnEl) {
        saturnEl.removeAttribute("data-saturn-anim");
        saturnEl.style.opacity = "";
        saturnEl.style.visibility = "";
      }
      saturnBannerEl?.removeAttribute("data-dither-paused");
    };

    void loadScrollTrigger().then(({ gsap, ScrollTrigger }) => {
      if (cancelled) return;

      mm = gsap.matchMedia();

      mm.add(MQ.motion, () => {
        const getStableVh = () => getStableViewportHeight();

        let metrics = measureStackMetrics(items, upperEl, saturnEl, getStableVh());
        let lastAnchorTop = -1;
        let lastStep = -1;
        let lastUpperTop = Number.NaN;
        const lastPads = new Array<number>(items.length).fill(-1);

        const syncUpperStickyTop = (vh: number) => {
          if (!upperEl) return;
          const topOffset = Math.min(0, Math.round(vh - upperEl.offsetHeight));
          if (topOffset !== lastUpperTop) {
            lastUpperTop = topOffset;
            upperEl.style.setProperty("--modules-upper-top", `${topOffset}px`);
          }
        };

        const applyStickyMetrics = () => {
          if (!metrics) return;
          const { anchorTop, step, padBottoms } = metrics;
          const baseChanged = anchorTop !== lastAnchorTop || step !== lastStep;

          for (let i = 0; i < items.length - 1; i++) {
            const item = items[i];
            const pad = padBottoms[i];
            if (baseChanged || lastPads[i] === -1) {
              item.style.position = "sticky";
              item.style.top = `${anchorTop + i * step}px`;
              item.style.pointerEvents = "none";
            }
            if (pad !== lastPads[i]) {
              lastPads[i] = pad;
              item.style.paddingBottom = pad > 0 ? `${pad}px` : "";
              item.style.marginBottom = pad > 0 ? `${-(pad + 1)}px` : "";
            }
          }

          const lastItem = items[items.length - 1];
          lastItem.style.position = "";
          lastItem.style.top = "";
          lastItem.style.paddingBottom = "";
          lastItem.style.marginBottom = "";
          lastItem.style.pointerEvents = "";

          lastAnchorTop = anchorTop;
          lastStep = step;
        };

        const syncSaturnAnim = createLatch<boolean>((active) => {
          if (saturnEl) toggleBoolAttr(saturnEl, "data-saturn-anim", active);
        }, false);
        const syncSaturnHidden = createLatch<boolean>((hidden) => {
          if (saturnEl) saturnEl.style.visibility = hidden ? "hidden" : "";
          if (upperEl) upperEl.style.visibility = hidden ? "hidden" : "";
          if (saturnBannerEl) toggleBoolAttr(saturnBannerEl, "data-dither-paused", hidden);
        }, false);
        let lastFadeOpacity = "";
        let lastFadeWholeUpper: boolean | null = null;

        const applySaturnFade = (rawProgress: number) => {
          if (!saturnEl || !metrics) return;
          const fadeTarget = metrics.fadeWholeUpper && upperEl ? upperEl : saturnEl;
          if (lastFadeWholeUpper !== null && lastFadeWholeUpper !== metrics.fadeWholeUpper) {
            if (upperEl) upperEl.style.opacity = "";
            saturnEl.style.opacity = "";
            lastFadeOpacity = "";
          }
          lastFadeWholeUpper = metrics.fadeWholeUpper;

          const progress = Math.max(0, Math.min(1, rawProgress));
          const eased = progress * progress * (3 - 2 * progress);
          const nextOpacity =
            progress <= 0 ? "" : progress >= 1 ? "0" : (1 - eased).toFixed(3);

          if (nextOpacity !== lastFadeOpacity) {
            fadeTarget.style.opacity = nextOpacity;
            lastFadeOpacity = nextOpacity;
          }
          syncSaturnAnim(progress > 0 && progress < 1);
          syncSaturnHidden(progress >= 1);
        };

        const syncSaturnFadeFromRect = () => {
          if (!metrics) return;
          const naturalTop0 = items[0].getBoundingClientRect().top;
          const fadeSpan = Math.max(1, metrics.saturnFadeStartY - metrics.saturnFadeEndY);
          applySaturnFade((metrics.saturnFadeStartY - naturalTop0) / fadeSpan);
        };

        const syncLayoutMetrics = () => {
          const vh = getStableVh();
          syncUpperStickyTop(vh);
          metrics = measureStackMetrics(items, upperEl, saturnEl, vh);
          applyStickyMetrics();
        };

        const syncAll = () => {
          syncLayoutMetrics();
          syncSaturnFadeFromRect();
        };

        const ro = new ResizeObserver(syncAll);
        ro.observe(listEl);
        if (upperEl) ro.observe(upperEl);
        for (const item of items) {
          ro.observe((item.firstElementChild as Element | null) ?? item);
        }

        const st = ScrollTrigger.create({
          trigger: items[0],
          start: () => {
            const endY = Math.max(0, metrics?.saturnFadeEndY ?? 80);
            const startY = Math.max(endY + 1, metrics?.saturnFadeStartY ?? getStableVh());
            return `top ${startY}px`;
          },
          end: () => `top ${Math.max(0, metrics?.saturnFadeEndY ?? 80)}px`,
          invalidateOnRefresh: true,
          refreshPriority: -1,
          onRefreshInit: syncLayoutMetrics,
          onUpdate: (self) => applySaturnFade(self.progress),
          onEnter: (self) => applySaturnFade(self.progress),
          onLeave: (self) => applySaturnFade(self.progress),
          onEnterBack: (self) => applySaturnFade(self.progress),
          onLeaveBack: (self) => applySaturnFade(self.progress),
          onRefresh: (self) => applySaturnFade(self.progress),
        });

        syncAll();

        return () => {
          st.kill();
          ro.disconnect();
          syncSaturnAnim(false);
          syncSaturnHidden(false);
          clearStickyStyles();
        };
      });

      mm.add(MQ.reduce, () => {
        clearStickyStyles();
      });
    });

    return () => {
      cancelled = true;
      mm?.revert();
      clearStickyStyles();
    };
  }, [moduleCount]);

  return { listRef, itemRefs };
}

