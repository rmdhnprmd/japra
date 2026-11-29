"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

export function useErpShellLayoutOffsets(enabled: boolean, pathname: string) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileTopBarRef = useRef<HTMLDivElement | null>(null);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const [isHeaderCompact, setIsHeaderCompact] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const scrollEl = scrollContainerRef.current;
    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    let rafId = 0;

    const evaluate = () => {
      rafId = 0;
      const isDesktop = mql.matches;
      const top = isDesktop ? (scrollEl?.scrollTop ?? 0) : window.scrollY;
      const maxScroll = isDesktop
        ? Math.max(0, (scrollEl?.scrollHeight ?? 0) - (scrollEl?.clientHeight ?? 0))
        : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      const enterY = isDesktop ? 52 : 36;
      const exitY = isDesktop ? 12 : 8;
      const minHeadroom = isDesktop ? 120 : 96;

      setIsHeaderCompact((prev) => {
        if (prev) return top > exitY;
        return top >= enterY && maxScroll >= minHeadroom;
      });
    };

    const scheduleEvaluate = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(evaluate);
    };

    scheduleEvaluate();
    scrollEl?.addEventListener("scroll", scheduleEvaluate, { passive: true });
    window.addEventListener("scroll", scheduleEvaluate, { passive: true });
    mql.addEventListener("change", scheduleEvaluate);

    const ro = new ResizeObserver(scheduleEvaluate);
    if (scrollEl) ro.observe(scrollEl);
    if (mainRef.current) ro.observe(mainRef.current);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      scrollEl?.removeEventListener("scroll", scheduleEvaluate);
      window.removeEventListener("scroll", scheduleEvaluate);
      mql.removeEventListener("change", scheduleEvaluate);
      ro.disconnect();
    };
  }, [enabled, pathname]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const scrollEl = scrollContainerRef.current;
    const bannerEl = bannerRef.current;
    const mobileTopEl = mobileTopBarRef.current;
    const mainEl = mainRef.current;
    if (!scrollEl && !mainEl) return;

    const syncOffsets = () => {
      const bannerH = bannerEl ? bannerEl.getBoundingClientRect().height : 0;
      if (scrollEl) {
        scrollEl.style.setProperty("--erp-banner-h", `${bannerH.toFixed(2)}px`);
      }
      if (mainEl && mobileTopEl) {
        const isDesktop = window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
        if (!isDesktop) {
          const mobileTopH = mobileTopEl.getBoundingClientRect().height;
          mainEl.style.setProperty("--erp-mobile-top-h", `${mobileTopH.toFixed(2)}px`);
        } else {
          mainEl.style.removeProperty("--erp-mobile-top-h");
        }
      }
    };

    syncOffsets();
    const ro = new ResizeObserver(syncOffsets);
    if (bannerEl) ro.observe(bannerEl, { box: "border-box" });
    if (mobileTopEl) ro.observe(mobileTopEl, { box: "border-box" });
    window.addEventListener("resize", syncOffsets, { passive: true });

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncOffsets);
    };
  }, [enabled]);

  return {
    scrollContainerRef,
    mobileTopBarRef,
    bannerRef,
    mainRef,
    isHeaderCompact,
  };
}
