"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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

function useOverlayDismissAndScrollLock(open: boolean, onClose: () => void, lockScroll: boolean) {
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

interface ErpModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  variant?: "center" | "command";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  panelClassName?: string;
  lockScroll?: boolean;
  children: React.ReactNode;
}

export function ErpModal({
  open,
  onClose,
  onExited,
  variant = "center",
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = "",
  panelClassName = "",
  lockScroll = true,
  children,
}: ErpModalProps) {
  const exitMs = variant === "command" ? 160 : 170;
  const { shouldRender, dataState } = useOverlayPresence(open, exitMs, onExited);

  useOverlayDismissAndScrollLock(open, onClose, lockScroll);

  if (!shouldRender) return null;

  const containerAlignment =
    variant === "command"
      ? "items-start justify-center px-4 pt-20"
      : "items-center justify-center p-4";
  const panelAnimClass = variant === "command" ? "erp-command-panel" : "erp-modal-panel";

  return (
    <div
      className={`erp-overlay-root fixed inset-0 z-50 flex ${containerAlignment}`}
      data-state={dataState}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={`erp-overlay-backdrop fixed inset-0 bg-[var(--overlay-backdrop)] backdrop-blur-xs ${backdropClassName}`}
        data-state={dataState}
        onClick={onClose}
        aria-hidden
      />
      <div
        className={`relative z-10 ${panelAnimClass} ${panelClassName}`}
        data-state={dataState}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

interface ErpDrawerProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  side?: "left" | "right";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  rootClassName?: string;
  backdropClassName?: string;
  panelClassName?: string;
  lockScroll?: boolean;
  children: React.ReactNode;
}

export function ErpDrawer({
  open,
  onClose,
  onExited,
  side = "right",
  ariaLabel,
  ariaLabelledBy,
  rootClassName = "",
  backdropClassName = "",
  panelClassName = "",
  lockScroll = true,
  children,
}: ErpDrawerProps) {
  const { shouldRender, dataState } = useOverlayPresence(open, 200, onExited);

  useOverlayDismissAndScrollLock(open, onClose, lockScroll);

  if (!shouldRender) return null;

  const isLeft = side === "left";
  const containerJustify = isLeft ? "justify-start" : "justify-end";
  const panelAnimClass = isLeft ? "erp-drawer-left" : "erp-drawer-right";

  return (
    <div
      className={`erp-overlay-root fixed inset-0 z-50 flex ${containerJustify} ${rootClassName}`}
      data-state={dataState}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={`erp-overlay-backdrop fixed inset-0 bg-[var(--overlay-backdrop)] backdrop-blur-xs ${backdropClassName}`}
        data-state={dataState}
        onClick={onClose}
        aria-hidden
      />
      <div
        className={`relative z-10 ${panelAnimClass} ${panelClassName}`}
        data-state={dataState}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
