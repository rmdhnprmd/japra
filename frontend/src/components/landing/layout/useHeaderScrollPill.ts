"use client";

import { useEffect, useRef, type RefObject } from "react";
import { loadScrollTrigger } from "../motion/load-gsap";
import { MQ } from "../motion/tokens";
import { mountHeaderScrollPill } from "./headerScrollPill";

/** Drives the desktop floating glass pill compression via GSAP ScrollTrigger. */
export function useHeaderScrollPill(capsuleRef: RefObject<HTMLDivElement | null>) {
  const pillRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const capsule = capsuleRef.current;
    const pill = pillRef.current;
    const left = leftRef.current;
    const nav = navRef.current;
    const right = rightRef.current;
    if (!capsule || !pill || !left || !nav || !right) return;
    if (window.matchMedia(MQ.reduce).matches) return;

    let cancelled = false;
    let started = false;
    let cleanup: (() => void) | undefined;

    const init = async () => {
      if (started || cancelled) return;
      started = true;
      const bundle = await loadScrollTrigger();
      if (cancelled) return;

      cleanup = mountHeaderScrollPill(bundle, { capsule, pill, left, nav, right });
    };

    const desktopMq = window.matchMedia(MQ.desktop);
    const onDesktopChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        void init();
      }
    };

    if (desktopMq.matches) {
      void init();
    } else {
      desktopMq.addEventListener("change", onDesktopChange);
    }

    return () => {
      cancelled = true;
      desktopMq.removeEventListener("change", onDesktopChange);
      cleanup?.();
    };
  }, [capsuleRef]);

  return { pillRef, leftRef, navRef, rightRef };
}

