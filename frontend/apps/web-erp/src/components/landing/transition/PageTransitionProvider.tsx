"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { markHeroIntroPlayed } from "../hero/intro/useHeroIntroLifecycle";
import { loadGsap, loadScrollTrigger, scheduleScrollTriggerRefresh } from "../motion/load-gsap";
import { scrollToTarget, syncScrollEngineImmediate } from "../motion/scroll-control";
import { MQ } from "../motion/tokens";
import {
  clearDestinationRevealStyles,
  playDestinationReveal,
  primeDestinationRevealState,
  queryDestinationRevealTargets,
  type PtxRevealTargets,
} from "./ptxDestinationReveal";
import {
  computePtxScalarField,
  extractMarchingSquaresClipPath,
} from "./ptxNoiseField";
import { isPtxEligibleRoute, PTX_CONFIG, type PtxOrigin } from "./ptxTypes";
import { createPtxWebglRenderer } from "./ptxWebglRenderer";

type ViewTransitionDoc = Document & {
  startViewTransition?: (updateCallback: () => Promise<void> | void) => {
    ready: Promise<void>;
    finished: Promise<void>;
    updateCallbackDone: Promise<void>;
    skipTransition: () => void;
  };
};

type PopoverEl = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function parseEligibleInternalTarget(
  anchor: HTMLAnchorElement,
  currentPathname: string,
): { href: string; pathname: string; hash: string } | null {
  if (
    anchor.target === "_blank" ||
    anchor.hasAttribute("download") ||
    anchor.hasAttribute("data-no-ptx")
  ) {
    return null;
  }

  const rawHref = anchor.getAttribute("href");
  if (!rawHref || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
    return null;
  }

  if (rawHref.startsWith("#")) {
    return null;
  }

  try {
    const url = new URL(rawHref, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (!isPtxEligibleRoute(url.pathname)) return null;

    if (url.pathname === currentPathname) {
      return null;
    }

    return {
      href: `${url.pathname}${url.search}${url.hash}`,
      pathname: url.pathname,
      hash: url.hash,
    };
  } catch {
    return null;
  }
}

function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      if (--remaining <= 0) {
        resolve();
      } else {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  });
}

function promoteToTopLayer(el: PopoverEl): void {
  try {
    el.setAttribute("popover", "manual");
    el.showPopover?.();
  } catch {
    // Fallback to standard fixed z-index when Popover API is unavailable
  }
}

function demoteFromTopLayer(el: PopoverEl): void {
  try {
    el.hidePopover?.();
  } catch {
    // Ignore if already closed or unsupported
  }
}

/**
 * Root-mounted Melon Studio 3-Tier Page Transition Controller (`"burn" | "grain" | "fade"`):
 * - Pre-warms the 2D 3-octave fBm scalar field & prefetches target routes on `pointerdown`.
 * - Intercepts cross-page navigations across `/`, `/about`, `/pricing`, `/docs`, `/docs/[slug]`, `/login`, and `/signup`.
 * - Coordinates Next.js App Router DOM commit with `document.startViewTransition`, Marching Squares
 *   SVG `clip-path`, top-layer WebGL ember/grain rim shader, and 55% Liquid/Ink H1 + Blueprint reveal.
 */
export function PageTransitionProvider() {
  const router = useRouter();
  const pathname = usePathname();

  const pathnameRef = useRef(pathname);
  const routeCommitResolverRef = useRef<((newPathname: string) => void) | null>(null);
  const lastOriginRef = useRef<PtxOrigin>({ x: 0.5, y: 0.5, t: 0 });
  const isTransitioningRef = useRef(false);
  const activeRevealCleanupRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    pathnameRef.current = pathname;
    if (routeCommitResolverRef.current) {
      const resolve = routeCommitResolverRef.current;
      routeCommitResolverRef.current = null;
      resolve(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    const rootEl = document.documentElement;

    const getValidOrigin = (fallbackEvent?: MouseEvent | PointerEvent): PtxOrigin => {
      const now = performance.now();
      const last = lastOriginRef.current;
      if (now - last.t <= PTX_CONFIG.originMaxAgeMs) {
        return last;
      }
      if (
        fallbackEvent &&
        (fallbackEvent.clientX !== 0 || fallbackEvent.clientY !== 0)
      ) {
        return {
          x: clamp01(fallbackEvent.clientX / Math.max(1, window.innerWidth)),
          y: clamp01(fallbackEvent.clientY / Math.max(1, window.innerHeight)),
          t: now,
        };
      }
      return { x: 0.5, y: 0.5, t: now };
    };

    const commitRouteChange = async (
      targetHref: string,
      targetPathname: string,
      targetHash: string,
    ): Promise<void> => {
      markHeroIntroPlayed();

      const waitForPathnameCommit = new Promise<void>((resolve) => {
        if (pathnameRef.current === targetPathname) {
          resolve();
          return;
        }
        const timeoutId = window.setTimeout(() => {
          if (routeCommitResolverRef.current) {
            routeCommitResolverRef.current = null;
          }
          resolve();
        }, 2400);

        routeCommitResolverRef.current = () => {
          window.clearTimeout(timeoutId);
          resolve();
        };
      });

      router.push(targetHref, { scroll: false });
      await waitForPathnameCommit;

      // Flush one microtask so sibling layout effects settle without waiting on rAF
      // (Chrome's ViewTransition suppresses rAF frames during updateCallback).
      await Promise.resolve();

      const prevScrollBehavior = rootEl.style.scrollBehavior;
      rootEl.style.scrollBehavior = "auto";
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      rootEl.style.scrollBehavior = prevScrollBehavior;
      syncScrollEngineImmediate(0);

      void loadScrollTrigger().then(({ ScrollTrigger }) => {
        scheduleScrollTriggerRefresh(ScrollTrigger, 20);
        if (targetHash && targetHash !== "#top") {
          window.setTimeout(() => {
            ScrollTrigger.refresh();
            scrollToTarget(targetHash);
          }, 90);
        }
      });
    };

    const runFadeTransition = async (
      targetHref: string,
      targetPathname: string,
      targetHash: string,
    ) => {
      const layer = document.createElement("div");
      layer.className = "ptx-fallback-layer is-blocking ptx-fade-curtain";
      layer.setAttribute("aria-hidden", "true");
      layer.style.transition = `opacity ${PTX_CONFIG.fade.inDurationMs}ms cubic-bezier(0.65, 0, 0.35, 1)`;
      document.body.appendChild(layer);

      await waitAnimationFrames(1);
      layer.style.opacity = "1";
      await new Promise((r) => window.setTimeout(r, PTX_CONFIG.fade.inDurationMs));

      await commitRouteChange(targetHref, targetPathname, targetHash);

      layer.style.transition = `opacity ${PTX_CONFIG.fade.outDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      layer.style.opacity = "0";
      layer.classList.remove("is-blocking");
      await new Promise((r) => window.setTimeout(r, PTX_CONFIG.fade.outDurationMs));
      layer.remove();
    };

    const runGrainFallbackTransition = async (
      targetHref: string,
      targetPathname: string,
      targetHash: string,
      origin: PtxOrigin,
    ) => {
      const { gsap } = await loadGsap();
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const scalar = computePtxScalarField(w, h, origin.x, origin.y);

      const layer = document.createElement("div") as PopoverEl;
      layer.className = "ptx-fallback-layer is-blocking";
      layer.setAttribute("aria-hidden", "true");
      const canvas = document.createElement("canvas");
      layer.appendChild(canvas);
      document.body.appendChild(layer);

      const renderer = createPtxWebglRenderer(canvas, scalar);
      if (!renderer) {
        layer.remove();
        await runFadeTransition(targetHref, targetPathname, targetHash);
        return;
      }

      const minLevel = scalar.min - PTX_CONFIG.grain.spray;
      const maxLevel = scalar.max + PTX_CONFIG.grain.band * 3.4;

      // Phase 1: Cover (0.66s, power2.inOut)
      await new Promise<void>((resolve) => {
        const state = { p: 0, heat: 1 };
        const tl = gsap.timeline({ onComplete: resolve });
        tl.to(
          state,
          {
            p: 1,
            duration: PTX_CONFIG.grain.coverDurationSec,
            ease: PTX_CONFIG.grain.coverEase,
            onUpdate: () => {
              const level = minLevel + (maxLevel - minLevel) * state.p;
              renderer.renderFrame({
                level,
                heat: state.heat,
                shaderMode: 1,
                band: PTX_CONFIG.grain.band,
                spray: PTX_CONFIG.grain.spray,
                core: PTX_CONFIG.grain.core,
              });
            },
          },
          0,
        );
        tl.to(
          state,
          {
            heat: 0,
            duration: PTX_CONFIG.grain.coolDurationSec,
            ease: PTX_CONFIG.grain.coolEase,
          },
          PTX_CONFIG.grain.coolStartSec,
        );
      });

      await commitRouteChange(targetHref, targetPathname, targetHash);
      const revealTargets = queryDestinationRevealTargets();
      primeDestinationRevealState(gsap, revealTargets);
      await waitAnimationFrames(2);

      // Phase 2: Uncover (0.85s, power1.inOut) with destination reveal at 0.36s
      layer.classList.remove("is-blocking");
      let revealFired = false;

      await new Promise<void>((resolve) => {
        const state = { p: 0, heat: 0 };
        const tl = gsap.timeline({ onComplete: resolve });
        tl.to(
          state,
          {
            heat: 1,
            duration: PTX_CONFIG.grain.heatUpDurationSec,
            ease: PTX_CONFIG.grain.heatUpEase,
          },
          0,
        );
        tl.to(
          state,
          {
            p: 1,
            duration: PTX_CONFIG.grain.uncoverDurationSec,
            ease: PTX_CONFIG.grain.uncoverEase,
            onUpdate: () => {
              const level = minLevel + (maxLevel - minLevel) * state.p;
              renderer.renderFrame({
                level,
                heat: state.heat,
                shaderMode: 2,
                band: PTX_CONFIG.grain.band,
                spray: PTX_CONFIG.grain.spray,
                core: PTX_CONFIG.grain.core,
              });
            },
          },
          PTX_CONFIG.grain.uncoverStartSec,
        );
        tl.call(
          () => {
            if (revealFired) return;
            revealFired = true;
            activeRevealCleanupRef.current?.();
            activeRevealCleanupRef.current = playDestinationReveal(
              gsap,
              revealTargets,
            );
          },
          [],
          PTX_CONFIG.grain.revealAtSec,
        );
      });

      renderer.destroy();
      layer.remove();
    };

    const runBurnViewTransition = async (
      targetHref: string,
      targetPathname: string,
      targetHash: string,
      origin: PtxOrigin,
    ) => {
      const vtDoc = document as ViewTransitionDoc;
      if (typeof vtDoc.startViewTransition !== "function") {
        await runGrainFallbackTransition(
          targetHref,
          targetPathname,
          targetHash,
          origin,
        );
        return;
      }

      const { gsap } = await loadGsap();
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const scalar = computePtxScalarField(w, h, origin.x, origin.y);

      const layer = document.createElement("div") as PopoverEl;
      layer.className = "ptx-bt-layer";
      layer.setAttribute("aria-hidden", "true");
      const canvas = document.createElement("canvas");
      layer.appendChild(canvas);
      document.body.appendChild(layer);

      const renderer = createPtxWebglRenderer(canvas, scalar);
      if (!renderer) {
        layer.remove();
        await runFadeTransition(targetHref, targetPathname, targetHash);
        return;
      }

      // Note: Pre-commit Next.js route BEFORE priming or starting ViewTransition?
      // No — startViewTransition MUST wrap the DOM mutation so ::view-transition-old(root) captures the old route!
      rootEl.classList.add("ptx-burn");

      let vtAborted = false;
      let commitPromise: Promise<void> | null = null;
      let revealTargets: PtxRevealTargets = {
        heading: null,
        subElements: [],
        cardElements: [],
      };
      let vt: ReturnType<NonNullable<ViewTransitionDoc["startViewTransition"]>> | null =
        null;

      try {
        vt = vtDoc.startViewTransition(async () => {
          commitPromise = commitRouteChange(targetHref, targetPathname, targetHash);
          await commitPromise;
          if (vtAborted) return;
          revealTargets = queryDestinationRevealTargets();
          primeDestinationRevealState(gsap, revealTargets);
        });

        await vt.ready;

        // Promote .ptx-bt-layer into Top Layer AFTER vt.ready so it sits strictly ABOVE ::view-transition-new(root)
        promoteToTopLayer(layer);

        let vtEffect: KeyframeEffect | null = null;
        let vtAnim: Animation | null = null;
        try {
          vtAnim = rootEl.animate(
            [{ clipPath: "inset(50%)" }, { clipPath: "inset(50%)" }],
            {
              duration: PTX_CONFIG.burn.durationSec * 1000 + 500,
              fill: "both",
              pseudoElement: "::view-transition-new(root)",
            } as KeyframeAnimationOptions,
          );
          vtAnim.pause();
          vtEffect = vtAnim.effect as KeyframeEffect;
        } catch {
          vtEffect = null;
        }

        const minLevel = scalar.min - 0.07;
        const maxLevel = scalar.max + 0.01;
        let revealFired = false;

        await new Promise<void>((resolve) => {
          const state = { p: 0 };
          gsap.to(state, {
            p: 1,
            duration: PTX_CONFIG.burn.durationSec,
            ease: PTX_CONFIG.burn.ease,
            onUpdate: () => {
              const level = minLevel + (maxLevel - minLevel) * state.p;
              const clipPath = extractMarchingSquaresClipPath(scalar, level);
              if (vtEffect) {
                vtEffect.setKeyframes([{ clipPath }, { clipPath }]);
              }
              renderer.renderFrame({
                level,
                heat: 1.0,
                shaderMode: 0,
                band: PTX_CONFIG.burn.band,
                spray: PTX_CONFIG.burn.spray,
                core: PTX_CONFIG.burn.core,
              });

              if (!revealFired && state.p >= PTX_CONFIG.burn.revealRatio) {
                revealFired = true;
                activeRevealCleanupRef.current?.();
                activeRevealCleanupRef.current = playDestinationReveal(
                  gsap,
                  revealTargets,
                );
              }
            },
            onComplete: () => {
              if (!revealFired) {
                revealFired = true;
                activeRevealCleanupRef.current?.();
                activeRevealCleanupRef.current = playDestinationReveal(
                  gsap,
                  revealTargets,
                );
              }
              vtAnim?.cancel();
              vt?.skipTransition();
              resolve();
            },
          });
        });
      } catch (err) {
        vtAborted = true;
        console.warn("[ptx] viewTransition aborted; falling back cleanly:", err);
        vt?.skipTransition();
        if (commitPromise) {
          await commitPromise;
        }
        // Clear any primed state and still run the Liquid/Ink destination reveal cleanly
        clearDestinationRevealStyles(gsap, revealTargets);
        const fallbackTargets = queryDestinationRevealTargets();
        primeDestinationRevealState(gsap, fallbackTargets);
        activeRevealCleanupRef.current?.();
        activeRevealCleanupRef.current = playDestinationReveal(
          gsap,
          fallbackTargets,
        );
      } finally {
        vtAborted = true;
        demoteFromTopLayer(layer);
        rootEl.classList.remove("ptx-burn");
        renderer.destroy();
        layer.remove();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const origin: PtxOrigin = {
        x: clamp01(e.clientX / w),
        y: clamp01(e.clientY / h),
        t: performance.now(),
      };
      lastOriginRef.current = origin;

      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const parsed = parseEligibleInternalTarget(anchor, pathnameRef.current);
      if (!parsed) return;

      if (!window.matchMedia(MQ.reduce).matches) {
        computePtxScalarField(w, h, origin.x, origin.y);
      }
      router.prefetch(parsed.pathname);
    };

    const handleClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const parsed = parseEligibleInternalTarget(anchor, pathnameRef.current);
      if (!parsed) return;

      e.preventDefault();
      if (isTransitioningRef.current) return;

      isTransitioningRef.current = true;
      rootEl.setAttribute("data-ptx-active", "true");
      const origin = getValidOrigin(e);

      const finish = () => {
        isTransitioningRef.current = false;
        rootEl.removeAttribute("data-ptx-active");
      };

      if (window.matchMedia(MQ.reduce).matches) {
        void runFadeTransition(parsed.href, parsed.pathname, parsed.hash).finally(
          finish,
        );
        return;
      }

      void runBurnViewTransition(
        parsed.href,
        parsed.pathname,
        parsed.hash,
        origin,
      ).finally(finish);
    };

    window.addEventListener("pointerdown", handlePointerDown, {
      capture: true,
      passive: true,
    });
    window.addEventListener("click", handleClick, { capture: true });

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, {
        capture: true,
      });
      window.removeEventListener("click", handleClick, { capture: true });
      activeRevealCleanupRef.current?.();
    };
  }, [router]);

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden opacity-0"
    >
      <defs>
        <filter
          id="japra-ptx-liquid-filter"
          x="-20%"
          y="-30%"
          width="140%"
          height="160%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur
            id="japra-ptx-liquid-blur"
            in="SourceGraphic"
            stdDeviation="0"
            result="blur"
          />
          <feColorMatrix
            id="japra-ptx-liquid-matrix"
            in="blur"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
          />
        </filter>
      </defs>
    </svg>
  );
}
