"use client";

import { useEffect, useRef } from "react";
import { createLatch, toggleBoolAttr } from "../../motion/dom-latch";
import { loadScrollTrigger } from "../../motion/load-gsap";
import { MQ } from "../../motion/tokens";
import { getStableViewportHeight } from "../../motion/viewport";

type StackMetrics = {
  anchorTop: number;
  step: number;
  cardHeights: number[];
  padBottoms: number[];
  isShortUpper: boolean;
};

export function getModulesDeckLayout(
  viewportH: number,
  isCompactViewport: boolean,
): { anchorTop: number; step: number } {
  // Clear floating pill header (~72px) while exposing MOD_0x badge, title, and mockup header edge.
  const anchorTop = isCompactViewport
    ? Math.round(Math.min(82, Math.max(74, viewportH * 0.09)))
    : Math.round(Math.min(94, Math.max(80, viewportH * 0.1)));
  const step = isCompactViewport
    ? Math.round(Math.min(82, Math.max(72, viewportH * 0.088)))
    : Math.round(Math.min(90, Math.max(76, viewportH * 0.095)));
  return { anchorTop, step };
}

function measureStackMetrics(
  items: HTMLLIElement[],
  upperEl: HTMLElement | null,
  viewportH: number,
): StackMetrics | null {
  const count = items.length;
  if (count < 2) return null;

  const isCompactViewport = window.innerWidth < 768;
  const { anchorTop, step } = getModulesDeckLayout(viewportH, isCompactViewport);

  const cardHeights = items.map((el) => {
    const cardEl = el.firstElementChild as HTMLElement | null;
    return cardEl ? cardEl.offsetHeight : el.offsetHeight;
  });
  const lastCardH = cardHeights[count - 1];

  // Extend each sticky item's box via invisible bottom padding inside its spanning CSS Grid
  // area (without negative margin-bottom on the sticky box itself, which would collapse its
  // sticky margin box back to cardH - 1) so MOD_01..MOD_05 unstick in lockstep with MOD_06.
  const padBottoms = cardHeights.map((h, i) => {
    if (i === count - 1) return 0;
    let remainingGridH = lastCardH;
    for (let k = i; k < count - 1; k++) {
      remainingGridH += Math.max(0, cardHeights[k] - 1);
    }
    const desiredPad = Math.max(0, Math.round((count - 1 - i) * step + lastCardH - h));
    return Math.min(desiredPad, Math.max(0, remainingGridH - h));
  });

  const isShortUpper = upperEl ? viewportH - upperEl.offsetHeight < 0 : false;

  return { anchorTop, step, cardHeights, padBottoms, isShortUpper };
}

/**
 * Coordinates native CSS `position: sticky` card stacking metrics and pauses the upper
 * Saturn dither canvas once MOD_01 slides completely over it.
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
      listEl.style.display = "";
      listEl.style.gridTemplateColumns = "";
      listEl.style.gridTemplateRows = "";
      for (const item of items) {
        item.style.gridColumn = "";
        item.style.gridRow = "";
        item.style.alignSelf = "";
        item.style.position = "";
        item.style.top = "";
        item.style.paddingBottom = "";
        item.style.marginBottom = "";
        item.style.pointerEvents = "";
        item.style.transform = "";
      }
      if (upperEl) {
        upperEl.style.removeProperty("--modules-upper-top");
      }
      saturnBannerEl?.removeAttribute("data-dither-paused");
    };

    void loadScrollTrigger().then(({ gsap, ScrollTrigger }) => {
      if (cancelled) return;

      mm = gsap.matchMedia();

      mm.add(MQ.motion, () => {
        const getStableVh = () => getStableViewportHeight();

        let metrics = measureStackMetrics(items, upperEl, getStableVh());
        let lastAnchorTop = -1;
        let lastStep = -1;
        let lastUpperTop = Number.NaN;
        let lastTemplateRows = "";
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
          const { anchorTop, step, cardHeights, padBottoms } = metrics;
          const baseChanged = anchorTop !== lastAnchorTop || step !== lastStep;

          const templateRows = cardHeights
            .map((h) => `${Math.max(1, h - 1)}px`)
            .join(" ");
          if (templateRows !== lastTemplateRows) {
            lastTemplateRows = templateRows;
            listEl.style.display = "grid";
            listEl.style.gridTemplateColumns = "minmax(0, 1fr)";
            listEl.style.gridTemplateRows = templateRows;
          }

          for (let i = 0; i < items.length - 1; i++) {
            const item = items[i];
            const pad = padBottoms[i];
            if ((baseChanged || lastPads[i] === -1) && !item.hasAttribute("data-seam-frozen")) {
              item.style.gridColumn = "1";
              item.style.gridRow = `${i + 1} / -1`;
              item.style.alignSelf = "start";
              item.style.position = "sticky";
              item.style.top = `${anchorTop + i * step}px`;
              item.style.pointerEvents = "none";
            }
            if (pad !== lastPads[i]) {
              lastPads[i] = pad;
              item.style.paddingBottom = pad > 0 ? `${pad}px` : "";
              item.style.marginBottom = "";
            }
          }

          const lastItem = items[items.length - 1];
          lastItem.style.gridColumn = "1";
          lastItem.style.gridRow = `${items.length} / ${items.length + 1}`;
          lastItem.style.alignSelf = "start";
          lastItem.style.position = "";
          lastItem.style.top = "";
          lastItem.style.paddingBottom = "";
          lastItem.style.marginBottom = "";
          lastItem.style.pointerEvents = "";

          lastAnchorTop = anchorTop;
          lastStep = step;
        };

        const syncSaturnPaused = createLatch<boolean>((paused) => {
          if (saturnBannerEl) toggleBoolAttr(saturnBannerEl, "data-dither-paused", paused);
        }, false);

        const syncSaturnOcclusion = () => {
          if (!saturnEl || !metrics || metrics.isShortUpper) {
            syncSaturnPaused(false);
            return;
          }
          const card0 = (items[0].firstElementChild as HTMLElement | null) ?? items[0];
          const card0Rect = card0.getBoundingClientRect();
          const saturnRect = saturnEl.getBoundingClientRect();
          syncSaturnPaused(
            card0Rect.top <= saturnRect.top && card0Rect.bottom >= saturnRect.bottom,
          );
        };

        const syncLayoutMetrics = () => {
          const vh = getStableVh();
          syncUpperStickyTop(vh);
          metrics = measureStackMetrics(items, upperEl, vh);
          applyStickyMetrics();
        };

        const syncAll = () => {
          syncLayoutMetrics();
          syncSaturnOcclusion();
        };

        const ro = new ResizeObserver(syncAll);
        ro.observe(listEl);
        if (upperEl) ro.observe(upperEl);
        for (const item of items) {
          ro.observe((item.firstElementChild as Element | null) ?? item);
        }

        const st = ScrollTrigger.create({
          trigger: items[0],
          start: () => `top ${Math.max(0, metrics?.anchorTop ?? 80) + 2}px`,
          end: "max",
          invalidateOnRefresh: true,
          refreshPriority: -1,
          onRefreshInit: syncLayoutMetrics,
          onEnter: syncSaturnOcclusion,
          onLeave: syncSaturnOcclusion,
          onEnterBack: syncSaturnOcclusion,
          onLeaveBack: syncSaturnOcclusion,
          onRefresh: syncSaturnOcclusion,
        });

        syncAll();

        return () => {
          st.kill();
          ro.disconnect();
          syncSaturnPaused(false);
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

