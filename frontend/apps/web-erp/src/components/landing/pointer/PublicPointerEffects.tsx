"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { MQ } from "../motion/tokens";
import {
  createCustomCursorController,
  type CustomCursorController,
} from "./customCursorController";
import type { FluidMistController } from "./fluidMistEngine";

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";
const PUBLIC_ROUTES = new Set(["/", "/about", "/pricing"]);

function isPublicPointerRoute(pathname: string): boolean {
  return (
    PUBLIC_ROUTES.has(pathname) ||
    pathname === "/docs" ||
    pathname.startsWith("/docs/")
  );
}

function getEligibilitySnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia(FINE_POINTER_QUERY).matches &&
    !window.matchMedia(MQ.reduce).matches
  );
}

function subscribeEligibility(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const fineMq = window.matchMedia(FINE_POINTER_QUERY);
  const reduceMq = window.matchMedia(MQ.reduce);
  fineMq.addEventListener("change", onStoreChange);
  reduceMq.addEventListener("change", onStoreChange);
  return () => {
    fineMq.removeEventListener("change", onStoreChange);
    reduceMq.removeEventListener("change", onStoreChange);
  };
}

function getIntroReadySnapshot(): boolean {
  if (typeof document === "undefined") return false;
  const state = document.documentElement.getAttribute("data-intro-state");
  return state === null || state === "done";
}

function subscribeIntroReady(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-intro-state"],
  });
  return () => {
    observer.disconnect();
  };
}

const getServerFalse = () => false;

/**
 * Root-mounted pointer stage (direct child of `<body>`, outside `<main class="isolate">`)
 * hosting the lazy-loaded WebGL2 fluid "mist" canvas and imperative morphing cursor.
 * Active strictly on public marketing & guide routes (`/`, `/about`, `/pricing`, `/docs`, `/docs/*`).
 */
export function PublicPointerEffects() {
  const pathname = usePathname();
  const isPublicRoute = isPublicPointerRoute(pathname);

  const isEligible = useSyncExternalStore(
    subscribeEligibility,
    getEligibilitySnapshot,
    getServerFalse,
  );
  const isIntroReady = useSyncExternalStore(
    subscribeIntroReady,
    getIntroReadySnapshot,
    getServerFalse,
  );

  const shouldMountCursor = isPublicRoute && isEligible;
  const shouldInitFluid = shouldMountCursor && isIntroReady;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRootRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const controllerRef = useRef<CustomCursorController | null>(null);

  useEffect(() => {
    if (!shouldMountCursor) return;
    const rootEl = cursorRootRef.current;
    const blobEl = blobRef.current;
    const dotEl = dotRef.current;
    if (!rootEl || !blobEl || !dotEl) return;

    const controller = createCustomCursorController(rootEl, blobEl, dotEl);
    controllerRef.current = controller;

    return () => {
      controller.destroy();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [shouldMountCursor]);

  useEffect(() => {
    if (!shouldInitFluid) return;
    const canvas = canvasRef.current;
    const controller = controllerRef.current;
    if (!canvas || !controller) return;

    let cancelled = false;
    let engineInstance: FluidMistController | null = null;

    const loadFluidEngine = () => {
      if (cancelled) return;
      void import("./fluidMistEngine").then(({ createFluidMistEngine }) => {
        if (cancelled) return;
        const engine = createFluidMistEngine(canvas);
        if (!engine) return;
        engineInstance = engine;
        controller.attachFluidEngine(engine);
      });
    };

    const useRic = typeof window.requestIdleCallback === "function";
    const idleId = useRic
      ? window.requestIdleCallback(loadFluidEngine, { timeout: 500 })
      : window.setTimeout(loadFluidEngine, 120);

    return () => {
      cancelled = true;
      if (useRic && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
      if (controllerRef.current === controller) {
        controller.attachFluidEngine(null);
      }
      engineInstance?.destroy();
      engineInstance = null;
    };
  }, [shouldInitFluid]);

  useEffect(() => {
    if (!shouldMountCursor) return;
    controllerRef.current?.resetRoute();
  }, [pathname, shouldMountCursor]);

  if (!shouldMountCursor) {
    return null;
  }

  return (
    <div aria-hidden="true" className="japra-pointer-stage">
      {shouldInitFluid ? <canvas ref={canvasRef} className="japra-fluid-canvas" /> : null}
      <div ref={cursorRootRef} className="japra-cursor">
        <span ref={blobRef} className="japra-cursor__blob" />
        <span ref={dotRef} className="japra-cursor__dot" />
      </div>
    </div>
  );
}
