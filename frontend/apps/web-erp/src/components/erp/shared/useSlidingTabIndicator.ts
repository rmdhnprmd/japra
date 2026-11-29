"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

interface PendingLinkSlide {
  groupKey: string;
  fromLeft: number;
  fromWidth: number;
  toHref: string;
  timestamp: number;
}

const LINK_SLIDE_TTL_MS = 4000;
let pendingLinkSlide: PendingLinkSlide | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function measureActiveTab(container: HTMLElement): { left: number; width: number } | null {
  const activeEl = container.querySelector<HTMLElement>("[data-tab-active='true']");
  if (!activeEl) return null;
  return { left: activeEl.offsetLeft, width: activeEl.offsetWidth };
}

export function queueLinkTabSlide(groupKey: string, fromLeft: number, fromWidth: number, toHref: string) {
  pendingLinkSlide = { groupKey, fromLeft, fromWidth, toHref, timestamp: Date.now() };
}

function applyIndicatorRect(
  indicator: HTMLElement,
  rect: { left: number; width: number } | null,
  immediate: boolean,
): number | null {
  if (!rect) {
    indicator.style.opacity = "0";
    indicator.style.width = "0px";
    return null;
  }

  indicator.style.transition = immediate ? "none" : "";
  indicator.style.transform = `translateX(${rect.left}px)`;
  indicator.style.width = `${rect.width}px`;
  indicator.style.opacity = "1";

  if (!immediate) return null;
  return window.requestAnimationFrame(() => {
    indicator.style.transition = "";
  });
}

export function useSlidingTabIndicator(
  containerRef: RefObject<HTMLElement | null>,
  indicatorRef: RefObject<HTMLSpanElement | null>,
  activeIdentity: string | null,
  structureSignature: string,
  linkGroupKey?: string,
) {
  const initializedRef = useRef(false);
  const currentRectRef = useRef<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const targetRect = measureActiveTab(container);
    currentRectRef.current = targetRect;
    container.dataset.indicatorReady = "true";

    let raf1: number | null = null;
    let raf2: number | null = null;
    const isInitialMount = !initializedRef.current;
    initializedRef.current = true;

    if (
      isInitialMount &&
      linkGroupKey &&
      activeIdentity &&
      pendingLinkSlide &&
      pendingLinkSlide.groupKey === linkGroupKey &&
      pendingLinkSlide.toHref === activeIdentity &&
      Date.now() - pendingLinkSlide.timestamp < LINK_SLIDE_TTL_MS &&
      !prefersReducedMotion() &&
      targetRect
    ) {
      const { fromLeft, fromWidth } = pendingLinkSlide;
      pendingLinkSlide = null;
      indicator.style.transition = "none";
      indicator.style.transform = `translateX(${fromLeft}px)`;
      indicator.style.width = `${fromWidth}px`;
      indicator.style.opacity = "1";
      raf1 = window.requestAnimationFrame(() => {
        indicator.style.transition = "";
        raf2 = window.requestAnimationFrame(() => {
          applyIndicatorRect(indicator, targetRect, false);
        });
      });
    } else {
      if (linkGroupKey && pendingLinkSlide?.groupKey === linkGroupKey) {
        pendingLinkSlide = null;
      }
      raf1 = applyIndicatorRect(indicator, targetRect, isInitialMount);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
    };
  }, [containerRef, indicatorRef, activeIdentity, structureSignature, linkGroupKey]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator || typeof ResizeObserver === "undefined") return;

    let rafId: number | null = null;
    const syncWithoutAnimation = () => {
      const rect = measureActiveTab(container);
      const prev = currentRectRef.current;
      if (prev && rect && prev.left === rect.left && prev.width === rect.width) return;
      if (!prev && !rect) return;
      currentRectRef.current = rect;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = applyIndicatorRect(indicator, rect, true);
    };

    const observer = new ResizeObserver(syncWithoutAnimation);
    observer.observe(container);
    const activeEl = container.querySelector<HTMLElement>("[data-tab-active='true']");
    if (activeEl) observer.observe(activeEl);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [containerRef, indicatorRef, activeIdentity, structureSignature]);

  return currentRectRef;
}
