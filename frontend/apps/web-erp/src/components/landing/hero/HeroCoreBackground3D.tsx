"use client";

import dynamic from "next/dynamic";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { MQ } from "../motion/tokens";
import { useIdleEffect } from "../motion/use-idle-effect";
import { STATIC_LOUVER_KNOT_FALLBACK_SVG } from "./core/HeroKnotFallbackSvg";
import { preloadIntroMorphBinary } from "./core/geometry/introMorphBinary";

const DevDebugPanel =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./HeroDebugPanel").then((m) => m.HeroDebugPanel), {
        ssr: false,
      })
    : null;

async function loadAndMountHeroScene(
  mountRef: RefObject<HTMLDivElement | null>,
  wrapperRef: RefObject<HTMLDivElement | null>,
  isCancelled: () => boolean,
): Promise<(() => void) | undefined> {
  const { mountHeroCoreScene } = await import("./core/scene/heroCoreScene");
  if (isCancelled() || !mountRef.current || !wrapperRef.current) return;
  return mountHeroCoreScene(mountRef.current, wrapperRef.current);
}

/**
 * Shared single-canvas WebGL stage:
 * - Act 1 (Intro): Renders morphed STL busts -> Hero Ribbon Knot over `#eef0f4 -> #121314` backdrop.
 * - Act 2/3 (Hero -> Bridge): Morphs Hero Ribbon Knot -> Particle Heart -> 72 BPM beating core.
 */
export function HeroCoreBackground3D() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const eagerStartedRef = useRef(false);

  // Eager mount on frame 1 whenever the Act 1 intro preloader is active
  useEffect(() => {
    if (window.matchMedia(MQ.reduce).matches) {
      mountRef.current?.removeAttribute("data-webgl-ready");
      return;
    }

    const introState = document.documentElement.getAttribute("data-intro-state");
    if (introState !== "pending" && introState !== "running") return;

    eagerStartedRef.current = true;
    let cancelled = false;
    let sceneCleanup: (() => void) | undefined;

    void preloadIntroMorphBinary();
    void loadAndMountHeroScene(mountRef, wrapperRef, () => cancelled).then(
      (cleanup) => {
        sceneCleanup = cleanup;
      },
    );

    return () => {
      cancelled = true;
      sceneCleanup?.();
    };
  }, []);

  // Preserve idle mount + zero intro-asset fetch when intro is skipped (`data-intro-state="done"`)
  const mountOnIdle = useCallback(
    async (isCancelled: () => boolean) => {
      if (eagerStartedRef.current) return;
      if (!mountRef.current || !wrapperRef.current) return;
      return loadAndMountHeroScene(mountRef, wrapperRef, isCancelled);
    },
    [],
  );

  useIdleEffect(mountOnIdle, { fallbackMs: 120 });

  return (
    <div
      ref={wrapperRef}
      data-intro="hero-core-bg"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 select-none"
    >
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        {/* Act 1 Alabaster -> Obsidian backdrop & radial portal behind WebGL canvas */}
        <div
          data-intro-backdrop
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-[#eef0f4]"
        >
          <div
            data-intro-backdrop-dark
            className="pointer-events-none absolute inset-0 bg-[#121314] opacity-0 will-change-[opacity]"
          />
          <div data-intro-portal className="pointer-events-none absolute inset-0" />
        </div>

        <div
          ref={mountRef}
          className="pointer-events-none relative z-[1] h-full w-full [&[data-webgl-ready=true]+div]:hidden"
        />
        <div
          data-hero-fallback-knot
          className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center"
        >
          {STATIC_LOUVER_KNOT_FALLBACK_SVG}
        </div>

        {/* Vignette mask fades in during the portal transition so #eef0f4 stays crisp */}
        <div
          data-hero-vignette
          className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(ellipse_88%_78%_at_50%_48%,transparent_38%,#121314_100%)]"
        />
      </div>
      {DevDebugPanel ? <DevDebugPanel /> : null}
    </div>
  );
}
