"use client";

import { useEffect, useRef, useState } from "react";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePosOverlayPresence(open: boolean, exitMs = 180, onExited?: () => void) {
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
      const effectiveExit = prefersReducedMotion() ? 0 : exitMs;
      raf1 = window.requestAnimationFrame(() => setVisible(false));
      timer = window.setTimeout(() => {
        wasOpenRef.current = false;
        setPresent(false);
        onExitedRef.current?.();
      }, effectiveExit);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [open, exitMs]);

  return {
    shouldRender: open || present,
    dataState: (open && visible ? "open" : "closed") as "open" | "closed",
  };
}

export function useEscapeAndScrollLock(open: boolean, onClose?: () => void, dismissible = true) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || !dismissible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, dismissible]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
}
