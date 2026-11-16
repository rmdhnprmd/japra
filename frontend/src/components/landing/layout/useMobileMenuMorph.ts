"use client";

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { loadGsap } from "../motion/load-gsap";
import { setScrollLocked } from "../motion/scroll-control";
import {
  applyStaticMenuState,
  playMenuCloseTimeline,
  playMenuOpenTimeline,
} from "./mobileMenuAnimations";

const DESKTOP_BP = 1024;

/** Handles mobile menu GSAP warm-up, scroll lock, keyboard escape, and liquid-morph choreography. */
export function useMobileMenuMorph(
  open: boolean,
  setOpen: Dispatch<SetStateAction<boolean>>,
) {
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const capsuleRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const barTopRef = useRef<HTMLSpanElement>(null);
  const barMidRef = useRef<HTMLSpanElement>(null);
  const barBotRef = useRef<HTMLSpanElement>(null);

  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const hasInteractedRef = useRef(false);
  const restoreFocusRef = useRef(true);

  /* Warm GSAP on idle only for mobile/tablet viewports so desktop initial load stays untouched. */
  useEffect(() => {
    if (window.innerWidth >= DESKTOP_BP) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const scheduleIdle =
      window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 250));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const id = scheduleIdle(() => {
      void loadGsap();
    });
    return () => cancelIdle(id);
  }, []);

  /* Keyboard escape, viewport breakpoint reset, and scroll lock while mobile menu is open. */
  useEffect(() => {
    if (!open) return;

    setScrollLocked(true);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        restoreFocusRef.current = true;
        setOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth >= DESKTOP_BP) {
        restoreFocusRef.current = false;
        setScrollLocked(false);
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      setScrollLocked(false);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open, setOpen]);

  /* Liquid-morph open/close choreography via dynamically loaded GSAP. */
  useEffect(() => {
    const capsule = capsuleRef.current;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    const barTop = barTopRef.current;
    const barMid = barMidRef.current;
    const barBot = barBotRef.current;
    if (!capsule || !sheet || !backdrop || !barTop || !barMid || !barBot) return;

    if (!hasInteractedRef.current && !open) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isDesktop = window.innerWidth >= DESKTOP_BP;
    const items = Array.from(sheet.querySelectorAll<HTMLElement>("[data-menu-item]"));
    const dividers = Array.from(sheet.querySelectorAll<HTMLElement>("[data-menu-divider]"));

    if (reduceMotion || (!open && isDesktop)) {
      tlRef.current?.kill();
      tlRef.current = null;
      applyStaticMenuState(
        { capsule, sheet, backdrop, barTop, barMid, barBot, menuBtn: menuBtnRef.current },
        items,
        dividers,
        open,
        isDesktop,
        restoreFocusRef.current,
      );
      return;
    }

    let cancelled = false;

    const run = async () => {
      const { gsap } = await loadGsap();
      if (cancelled) return;

      tlRef.current?.kill();
      const isCurrentTimeline = (tl: gsap.core.Timeline) => tlRef.current === tl;

      tlRef.current = open
        ? playMenuOpenTimeline(
            gsap,
            { capsule, sheet, backdrop, barTop, barMid, barBot },
            items,
            dividers,
            isCurrentTimeline,
          )
        : playMenuCloseTimeline(
            gsap,
            { capsule, sheet, backdrop, barTop, barMid, barBot, menuBtn: menuBtnRef.current },
            items,
            dividers,
            restoreFocusRef.current,
            isCurrentTimeline,
          );
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [open]);

  /* Clean up any running GSAP timeline on unmount. */
  useEffect(() => {
    return () => {
      tlRef.current?.kill();
    };
  }, []);

  const toggleMenu = useCallback(() => {
    hasInteractedRef.current = true;
    restoreFocusRef.current = true;
    setOpen((v) => !v);
  }, [setOpen]);

  const closeFromBackdrop = useCallback(() => {
    hasInteractedRef.current = true;
    restoreFocusRef.current = true;
    setOpen(false);
  }, [setOpen]);

  /** Unlock scroll synchronously so Lenis can handle the anchor jump in the same click. */
  const closeMenu = useCallback(() => {
    hasInteractedRef.current = true;
    restoreFocusRef.current = false;
    setScrollLocked(false);
    setOpen(false);
  }, [setOpen]);

  return {
    menuBtnRef,
    capsuleRef,
    sheetRef,
    backdropRef,
    barTopRef,
    barMidRef,
    barBotRef,
    toggleMenu,
    closeFromBackdrop,
    closeMenu,
  };
}
