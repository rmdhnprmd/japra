"use client";

import { useEffect, useRef, type RefObject } from "react";
import { mountHeaderScrollController } from "./headerScrollPill";

/** Drives the full-width header backdrop reveal and 50%-hero headroom hide/show behavior. */
export function useHeaderScrollPill(
  headerRef: RefObject<HTMLElement | null>,
  menuOpen: boolean,
) {
  const menuOpenRef = useRef(menuOpen);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
    const header = headerRef.current;
    if (menuOpen && header) {
      header.removeAttribute("data-nav-hidden");
      header.removeAttribute("inert");
    }
  }, [headerRef, menuOpen]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    return mountHeaderScrollController(header, () => menuOpenRef.current);
  }, [headerRef]);
}
