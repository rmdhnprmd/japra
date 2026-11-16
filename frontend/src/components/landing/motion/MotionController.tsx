"use client";

import { useEffect } from "react";
import { MQ } from "./tokens";
import { subscribeTabVisibility } from "./visibility";

function finalizeReveal(el: HTMLElement) {
  if (el.getAttribute("data-reveal") === "done") return;
  el.style.transitionDelay = "";
  el.setAttribute("data-reveal", "done");
}

function initRevealObserver() {
  const items = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
  const thresholdY = window.innerHeight * 0.95;
  const aboveFold: HTMLElement[] = [];
  const pending: HTMLElement[] = [];
  const timeoutSet = new Set<number>();

  // Batch all layout reads (getBoundingClientRect) before DOM attribute writes.
  items.forEach((el) => {
    if (el.getBoundingClientRect().top > thresholdY) {
      pending.push(el);
    } else {
      aboveFold.push(el);
    }
  });

  aboveFold.forEach((el) => el.setAttribute("data-reveal", "done"));
  pending.forEach((el) => el.setAttribute("data-reveal", "pending"));

  const revealIo = new IntersectionObserver(
    (entries) => {
      let batchIndex = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        const delayMs = Math.min(batchIndex * 80, 320);
        if (delayMs > 0) {
          el.style.transitionDelay = `${delayMs}ms`;
        }
        el.setAttribute("data-reveal", "revealing");

        let tid = 0;
        const onEnd = (e: TransitionEvent) => {
          if (e.target !== el || e.propertyName !== "transform") return;
          window.clearTimeout(tid);
          timeoutSet.delete(tid);
          el.removeEventListener("transitionend", onEnd);
          finalizeReveal(el);
        };
        el.addEventListener("transitionend", onEnd);

        tid = window.setTimeout(() => {
          timeoutSet.delete(tid);
          el.removeEventListener("transitionend", onEnd);
          finalizeReveal(el);
        }, 950 + delayMs);
        timeoutSet.add(tid);

        revealIo.unobserve(el);
        batchIndex++;
      });
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.01 },
  );

  pending.forEach((el) => revealIo.observe(el));

  return () => {
    revealIo.disconnect();
    timeoutSet.forEach((id) => window.clearTimeout(id));
    timeoutSet.clear();
  };
}

function initOffscreenObserver() {
  const loopEls = Array.from(document.querySelectorAll<HTMLElement>("[data-pause-offscreen]"));
  const loopIo = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        (entry.target as HTMLElement).toggleAttribute("data-offscreen", !entry.isIntersecting);
      });
    },
    { threshold: 0.01 },
  );
  loopEls.forEach((el) => loopIo.observe(el));

  return () => loopIo.disconnect();
}

/**
 * Page-level motion controller (zero external dependencies):
 * - Reveals below-the-fold [data-reveal] elements via IntersectionObserver + CSS transitions
 * - Cleans up reveal transition & stagger delay after completion so hover transitions stay instant
 * - Pauses off-screen CSS loop animations ([data-pause-offscreen]) to keep idle GPU usage low
 * - Pauses marquee/ping animations while the tab is hidden
 * Content is fully visible in SSR HTML; elements already in the initial viewport stay visible.
 */
export function MotionController() {
  useEffect(() => {
    const syncVisibility = (visible: boolean) => {
      document.documentElement.toggleAttribute("data-tab-hidden", !visible);
    };
    syncVisibility(!document.hidden);
    const unsubscribeVisibility = subscribeTabVisibility(syncVisibility);

    if (window.matchMedia(MQ.reduce).matches) {
      return unsubscribeVisibility;
    }

    const cleanupReveal = initRevealObserver();
    const cleanupOffscreen = initOffscreenObserver();

    return () => {
      unsubscribeVisibility();
      cleanupReveal();
      cleanupOffscreen();
    };
  }, []);

  return null;
}
