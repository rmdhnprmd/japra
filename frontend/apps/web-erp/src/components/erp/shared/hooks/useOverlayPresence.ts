"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

export interface OverlayPresenceResult {
  shouldRender: boolean;
  dataState: "open" | "closed";
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Coordinates mount lifecycle with CSS enter/exit transitions so overlays animate
 * smoothly from frame 1 on open and remain mounted until the exit transition finishes.
 */
export function useOverlayPresence(
  open: boolean,
  exitMs = 180,
  onExited?: () => void,
): OverlayPresenceResult {
  const [present, setPresent] = useState(open);
  const [visible, setVisible] = useState(open);
  const wasOpenRef = useRef(open);
  const onExitedRef = useRef(onExited);

  useEffect(() => {
    onExitedRef.current = onExited;
  }, [onExited]);

  useEffect(() => {
    let raf1: number | null = null;
    let raf2: number | null = null;
    let timer: number | null = null;

    if (open) {
      wasOpenRef.current = true;
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setPresent(true);
          setVisible(true);
        });
      });
    } else if (wasOpenRef.current) {
      const effectiveExitMs = prefersReducedMotion() ? 0 : exitMs;
      raf1 = window.requestAnimationFrame(() => {
        setVisible(false);
      });
      timer = window.setTimeout(() => {
        wasOpenRef.current = false;
        setPresent(false);
        onExitedRef.current?.();
      }, effectiveExitMs);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [open, exitMs]);

  const shouldRender = open || present;
  const dataState: "open" | "closed" = open && visible ? "open" : "closed";

  return { shouldRender, dataState };
}

/**
 * Holds a modal/drawer payload while its closing animation plays, then clears it
 * in `onExited` so titles and form state never flash or reset mid-transition.
 */
export function useOverlayTarget<T>() {
  const [target, setTarget] = useState<T | null>(null);
  const [open, setOpen] = useState(false);

  const openWith = useCallback((value: T) => {
    setTarget(value);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const clear = useCallback(() => {
    setTarget(null);
  }, []);

  return { target, open, openWith, close, clear };
}

export function useOverlayDismissAndScrollLock(open: boolean, onClose: () => void, lockScroll: boolean) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || !lockScroll) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, lockScroll]);
}

/**
 * Captures the element focused before an overlay opens, moves initial focus
 * into the dialog panel if not already inside, and restores focus to an explicit
 * returnFocusRef (when still connected) or the captured trigger element when
 * the overlay closes or unmounts.
 */
export function useOverlayFocusManagement(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  returnFocusRef?: RefObject<HTMLElement | null>,
) {
  const returnFocusRefLatest = useRef(returnFocusRef);

  useEffect(() => {
    returnFocusRefLatest.current = returnFocusRef;
  }, [returnFocusRef]);

  useEffect(() => {
    if (!open) return;

    const active = document.activeElement;
    const panel = panelRef.current;
    const previousFocus =
      active instanceof HTMLElement && (!panel || !panel.contains(active))
        ? active
        : null;

    if (panel && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }

    return () => {
      const explicitTarget = returnFocusRefLatest.current?.current;
      if (explicitTarget && explicitTarget.isConnected) {
        explicitTarget.focus({ preventScroll: true });
        return;
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open, panelRef]);
}
