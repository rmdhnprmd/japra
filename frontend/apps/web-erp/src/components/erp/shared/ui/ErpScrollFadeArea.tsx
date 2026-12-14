"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const SCROLL_EDGE_THRESHOLD_PX = 4;

export interface ScrollFadeState {
  canScrollUp: boolean;
  canScrollDown: boolean;
}

interface ErpScrollFadeAreaProps {
  children: ReactNode;
  className?: string;
  viewportClassName?: string;
  fadeFromClassName?: string;
  topFadeHeightClassName?: string;
  bottomFadeHeightClassName?: string;
  showTopFade?: boolean;
  showBottomFade?: boolean;
  hideScrollbar?: boolean;
  onScrollStateChange?: (state: ScrollFadeState) => void;
  ariaLabel?: string;
  role?: string;
}

/**
 * Reusable scrollable container with adaptive top and bottom edge fade overlays
 * that indicate when additional content exists outside the visible viewport.
 */
export function ErpScrollFadeArea({
  children,
  className,
  viewportClassName,
  fadeFromClassName = "from-surface via-surface/85 to-transparent",
  topFadeHeightClassName = "h-5",
  bottomFadeHeightClassName = "h-12",
  showTopFade = true,
  showBottomFade = true,
  hideScrollbar = true,
  onScrollStateChange,
  ariaLabel,
  role,
}: ErpScrollFadeAreaProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastStateRef = useRef<ScrollFadeState>({ canScrollUp: false, canScrollDown: false });
  const onScrollStateChangeRef = useRef(onScrollStateChange);
  const [scrollState, setScrollState] = useState<ScrollFadeState>({
    canScrollUp: false,
    canScrollDown: false,
  });

  useEffect(() => {
    onScrollStateChangeRef.current = onScrollStateChange;
  }, [onScrollStateChange]);

  const measureScroll = useCallback(() => {
    const el = viewportRef.current;
    const nextUp = el ? el.scrollTop > SCROLL_EDGE_THRESHOLD_PX : false;
    const nextDown = el
      ? el.scrollHeight - el.scrollTop - el.clientHeight > SCROLL_EDGE_THRESHOLD_PX
      : false;

    const prev = lastStateRef.current;
    if (prev.canScrollUp === nextUp && prev.canScrollDown === nextDown) {
      return;
    }

    const nextState: ScrollFadeState = { canScrollUp: nextUp, canScrollDown: nextDown };
    lastStateRef.current = nextState;
    setScrollState(nextState);
    onScrollStateChangeRef.current?.(nextState);
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport) return;

    const frameId = window.requestAnimationFrame(measureScroll);
    viewport.addEventListener("scroll", measureScroll, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measureScroll);
      observer.observe(viewport);
      if (content) {
        observer.observe(content);
      }
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      viewport.removeEventListener("scroll", measureScroll);
      observer?.disconnect();
    };
  }, [measureScroll, children]);

  return (
    <div className={cn("relative", className)}>
      <div
        ref={viewportRef}
        role={role}
        aria-label={ariaLabel}
        className={cn(
          "overflow-y-auto",
          hideScrollbar && "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          viewportClassName,
        )}
      >
        <div ref={contentRef}>{children}</div>
      </div>

      {showTopFade ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-[5] bg-gradient-to-b transition-opacity duration-200",
            fadeFromClassName,
            topFadeHeightClassName,
            scrollState.canScrollUp ? "opacity-100" : "opacity-0",
          )}
        />
      ) : null}

      {showBottomFade ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 z-[5] bg-gradient-to-t transition-opacity duration-200",
            fadeFromClassName,
            bottomFadeHeightClassName,
            scrollState.canScrollDown ? "opacity-100" : "opacity-0",
          )}
        />
      ) : null}
    </div>
  );
}
