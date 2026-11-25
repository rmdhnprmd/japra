"use client";

import { useRef } from "react";
import {
  HeroIntroLineOverlay,
  type HeroIntroLineOverlayHandle,
} from "./intro/HeroIntroLineOverlay";
import { PreloaderHud } from "./intro/PreloaderChrome";
import { useHeroIntroLifecycle } from "./intro/useHeroIntroLifecycle";

/**
 * Transparent Act 1 preloader overlay (`SIM 3C` / `loopsii.com` style):
 * renders SVG blueprint crosshair/split lines + minimal HUD over the shared `HeroCoreBackground3D`
 * WebGL stage so `Loader -> Hero -> Bridge` plays as one continuous 60fps animation.
 */
export function HeroIntroAnimator() {
  const overlayRef = useRef<HTMLDivElement>(null);
  const lineOverlayRef = useRef<HeroIntroLineOverlayHandle>(null);
  const hudWrapRef = useRef<HTMLDivElement>(null);
  const counterWrapRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  const dismissed = useHeroIntroLifecycle({
    overlayRef,
    lineOverlayRef,
    hudWrapRef,
    counterWrapRef,
    counterRef,
  });

  if (dismissed) {
    return null;
  }

  return (
    <div
      ref={overlayRef}
      data-intro-preloader
      aria-hidden="true"
      className="fixed inset-0 z-[90] pointer-events-auto select-none overflow-hidden"
    >
      <HeroIntroLineOverlay controllerRef={lineOverlayRef} />
      <PreloaderHud
        hudWrapRef={hudWrapRef}
        counterWrapRef={counterWrapRef}
        counterRef={counterRef}
      />
    </div>
  );
}
