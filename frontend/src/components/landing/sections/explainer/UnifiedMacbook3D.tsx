"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { MQ } from "../../motion/tokens";
import { StaticMacbookSvg } from "./StaticMacbookSvg";
import type { UnifiedMacbookController } from "./unifiedMacbookScene";

/**
 * Viewport-deferred Three.js Space-Grey 3D MacBook Pro 16" showcase
 * for the "Unified Stack" callout card. Lazily boots WebGL when scrolled near,
 * rotates 360° smoothly, and toggles lid open/close on click, tap, or keyboard Enter/Space.
 */
export const UnifiedMacbook3D = memo(function UnifiedMacbook3D() {
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<UnifiedMacbookController | null>(null);
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (window.matchMedia(MQ.reduce).matches) {
      mount.removeAttribute("data-webgl-ready");
      return;
    }

    let cancelled = false;
    let started = false;

    const start = async () => {
      if (started || cancelled) return;
      started = true;

      const { mountUnifiedMacbookScene } = await import("./unifiedMacbookScene");
      if (cancelled || !mountRef.current) return;

      const controller = mountUnifiedMacbookScene(mountRef.current, setIsOpen);
      if (!controller) return;
      controllerRef.current = controller;
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          void start();
        }
      },
      { rootMargin: "600px 0px", threshold: 0.01 },
    );
    io.observe(mount);

    return () => {
      cancelled = true;
      io.disconnect();
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      controllerRef.current?.toggleOpen();
    }
  }, []);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={!isOpen}
      aria-label={
        isOpen
          ? "3D MacBook Pro running JapraERP Unified Stack dashboard. Click or press Enter to close lid."
          : "3D MacBook Pro closed. Click or press Enter to open lid."
      }
      onKeyDown={handleKeyDown}
      className="relative flex h-[15rem] w-full shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d591fe] sm:h-[16.5rem] sm:w-[19rem] xl:h-[17.5rem] xl:w-[22.5rem]"
    >
      <div
        ref={mountRef}
        className="h-full w-full [&[data-webgl-ready=true]+div]:hidden"
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <StaticMacbookSvg />
      </div>
    </div>
  );
});
