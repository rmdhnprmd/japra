import { groupByVisualLine } from "../../motion/heroTextScroll";
import { setScrollLocked } from "../../motion/scroll-control";
import {
  clearHeroIntroTargetProps,
  type GsapInstance,
  NAV_DROPLET_PX,
  NAV_ITEM_CLEAR_PROPS,
  NAV_PILL_CLEAR_PROPS,
  queryHeroIntroTargets,
  setInitialIntroStates,
} from "./heroIntroTargets";
import {
  createTelemetrySyncer,
  type PreloaderRefs,
  STATUS_INIT,
  TOP_SCROLL_THRESHOLD_PX,
} from "./preloaderTelemetry";

export { STATUS_INIT, TOP_SCROLL_THRESHOLD_PX, type PreloaderRefs };

type SplitTextClass = typeof import("gsap/SplitText")["SplitText"];

function scheduleMaskedLineRows(
  tl: gsap.core.Timeline,
  lines: HTMLElement[][],
  startAt: number,
  duration: number,
  stagger: number,
) {
  lines.forEach((lineEls, idx) => {
    tl.to(
      lineEls,
      {
        yPercent: 0,
        duration,
        ease: "power4.out",
      },
      startAt + idx * stagger,
    );
  });
}

export function buildHeroIntroTimeline(
  gsap: GsapInstance,
  SplitText: SplitTextClass,
  rootEl: HTMLElement,
  refs: PreloaderRefs,
  onDone?: () => void,
  onSeen?: () => void,
): () => void {
  const preloaderItems = refs.overlay
    ? gsap.utils.toArray<HTMLElement>("[data-preloader-item]", refs.overlay)
    : [];
  const targets = queryHeroIntroTargets(gsap);
  const syncTelemetry = createTelemetrySyncer(refs);

  // Measure navCapsule before animations run to avoid mid-tween getComputedStyle/layout reads.
  const measureNavMetrics = () => ({
    width: targets.navCapsule?.offsetWidth || NAV_DROPLET_PX,
    height: targets.navCapsule?.offsetHeight || 62,
    radius: targets.navCapsule
      ? Number.parseFloat(
          getComputedStyle(targets.navCapsule).borderTopLeftRadius,
        ) || 32
      : 32,
  });
  let navMetrics = measureNavMetrics();
  let navMetricsDirty = false;
  const onResize = () => {
    navMetricsDirty = true;
  };
  window.addEventListener("resize", onResize, { passive: true });

  const getNavMetrics = () => {
    if (navMetricsDirty) {
      navMetrics = measureNavMetrics();
      navMetricsDirty = false;
    }
    return navMetrics;
  };

  syncTelemetry(0);
  setInitialIntroStates(gsap, refs, preloaderItems, targets);
  rootEl.setAttribute("data-intro-state", "running");

  let subheadSplit: InstanceType<SplitTextClass> | null = null;

  const clearHeroTargets = () => {
    subheadSplit?.revert();
    subheadSplit = null;
    clearHeroIntroTargetProps(gsap, targets);
  };

  const markIntroSeen = () => {
    onSeen?.();
  };

  const progress = { value: 0 };
  let isCompleted = false;
  let isDisposed = false;
  let fontWaitTimerId: number | null = null;

  const tl = gsap.timeline({
    defaults: { ease: "expo.out" },
    onComplete: () => {
      isCompleted = true;
      if (fontWaitTimerId !== null) {
        window.clearTimeout(fontWaitTimerId);
        fontWaitTimerId = null;
      }
      window.removeEventListener("resize", onResize);
      markIntroSeen();
      rootEl.setAttribute("data-intro-state", "done");
      setScrollLocked(false);
      clearHeroTargets();
      window.dispatchEvent(new CustomEvent("japra:intro-complete"));
      onDone?.();
    },
  });

  /* ---- Phase 1: Boot counter, telemetry card & progress hairline (0.00s -> 2.15s) ---- */
  tl.to(
    progress,
    {
      value: 100,
      duration: 2.15,
      ease: "power2.inOut",
      onUpdate: () => {
        syncTelemetry(progress.value);
      },
    },
    0,
  );

  if (refs.bar) {
    tl.to(refs.bar, { scaleX: 1, duration: 2.15, ease: "power2.inOut" }, 0);
  }

  /* If web fonts are still downloading on a slow connection, hold briefly at 100% (max 600ms) before curtain lift. */
  if (typeof document !== "undefined" && "fonts" in document) {
    tl.call(
      () => {
        if (isDisposed || isCompleted || document.fonts.status !== "loading") {
          return;
        }
        tl.pause();
        let resumed = false;
        const resume = () => {
          if (resumed || isDisposed || isCompleted) return;
          resumed = true;
          if (fontWaitTimerId !== null) {
            window.clearTimeout(fontWaitTimerId);
            fontWaitTimerId = null;
          }
          tl.play();
        };
        fontWaitTimerId = window.setTimeout(resume, 600);
        void document.fonts.ready.then(resume, resume);
      },
      undefined,
      2.22,
    );
  }

  /* Split subheadline and measure visual lines after fonts finish loading (before curtain lift). */
  tl.call(
    () => {
      if (isDisposed || isCompleted) return;

      const eyebrowLines = groupByVisualLine(targets.eyebrows);
      const rotatorLines = groupByVisualLine(targets.rotatorWords);
      const softLines = groupByVisualLine(targets.softWords);
      const ctaLines = groupByVisualLine(targets.ctaItems);

      scheduleMaskedLineRows(tl, eyebrowLines, 3.28, 0.65, 0.08);
      scheduleMaskedLineRows(tl, rotatorLines, 3.36, 0.72, 0.09);

      const softStartAt = 3.36 + Math.max(1, rotatorLines.length) * 0.09;
      scheduleMaskedLineRows(tl, softLines, softStartAt, 0.72, 0.09);

      const subheadStartAt = softStartAt + Math.max(1, softLines.length) * 0.09 + 0.04;
      if (targets.subhead) {
        subheadSplit = SplitText.create(targets.subhead, {
          type: "lines",
          mask: "lines",
        });
        gsap.set(targets.subhead, { opacity: 1 });
        if (subheadSplit.lines.length > 0) {
          gsap.set(subheadSplit.lines, {
            yPercent: 120,
            willChange: "transform",
          });
          tl.to(
            subheadSplit.lines,
            {
              yPercent: 0,
              duration: 0.65,
              stagger: 0.075,
              ease: "power4.out",
            },
            subheadStartAt,
          );
        }
      }

      scheduleMaskedLineRows(tl, ctaLines, subheadStartAt + 0.1, 0.65, 0.09);
    },
    undefined,
    2.3,
  );

  /* ---- Phase 2: Preloader content exit + Two-layer curtain wipe (2.35s -> 3.58s) ---- */
  if (preloaderItems.length > 0) {
    tl.to(
      preloaderItems,
      {
        y: -24,
        opacity: 0,
        duration: 0.45,
        stagger: 0.045,
        ease: "power3.in",
      },
      2.35,
    );
  }

  if (refs.mainCurtain) {
    tl.to(
      refs.mainCurtain,
      { yPercent: -100, duration: 0.96, ease: "expo.inOut" },
      2.48,
    );
  }

  if (refs.trailCurtain) {
    tl.to(
      refs.trailCurtain,
      {
        yPercent: -100,
        duration: 1.0,
        ease: "expo.inOut",
        onComplete: () => {
          markIntroSeen();
          setScrollLocked(false);
          if (refs.overlay) {
            refs.overlay.style.pointerEvents = "none";
            refs.overlay.style.display = "none";
          }
        },
      },
      2.58,
    );
  }

  /* ---- Phase 3: Post-curtain Hero entrance reveal (3.18s -> ~5.05s) ---- */
  if (targets.grid) {
    tl.to(
      targets.grid,
      { opacity: 1, scale: 1, duration: 1.08, ease: "power3.out" },
      3.18,
    );
  }
  tl.call(
    () => {
      window.dispatchEvent(new CustomEvent("japra:hero-reveal"));
    },
    undefined,
    3.18,
  );
  if (targets.coreBg) {
    tl.to(
      targets.coreBg,
      { opacity: 1, scale: 1, duration: 1.08, ease: "power3.out" },
      3.18,
    );
  }

  if (targets.navPill) {
    tl.to(
      targets.navPill,
      {
        opacity: 1,
        y: 0,
        scaleX: 0.88,
        scaleY: 1.14,
        duration: 0.26,
        ease: "power3.out",
      },
      3.48,
    )
      .to(
        targets.navPill,
        {
          scaleX: 1.18,
          scaleY: 0.84,
          duration: 0.16,
          ease: "sine.inOut",
        },
        3.74,
      )
      .to(
        targets.navPill,
        {
          width: () => getNavMetrics().width,
          height: () => getNavMetrics().height,
          borderRadius: () => getNavMetrics().radius,
          scaleX: 1,
          scaleY: 1,
          duration: 0.56,
          ease: "power3.out",
          onComplete: () => {
            if (targets.navPill) {
              gsap.set(targets.navPill, { clearProps: NAV_PILL_CLEAR_PROPS });
            }
          },
        },
        3.88,
      );
  }

  if (targets.visibleNavItems.length > 0) {
    tl.to(
      targets.visibleNavItems,
      {
        opacity: 1,
        scaleX: 1,
        scaleY: 1,
        y: 0,
        duration: 0.4,
        stagger: 0.065,
        ease: "back.out(1.4)",
        onComplete: () => {
          gsap.set(targets.navItems, { clearProps: NAV_ITEM_CLEAR_PROPS });
        },
      },
      4.36,
    );
  }

  if (targets.stageWrap) {
    tl.to(
      targets.stageWrap,
      { opacity: 1, y: 0, scale: 1, duration: 0.95 },
      3.6,
    );
  }

  if (targets.stageTopbar) {
    tl.to(
      targets.stageTopbar,
      { opacity: 1, y: 0, duration: 0.64, ease: "power3.out" },
      3.74,
    );
  }

  if (targets.stageNodes.length > 0) {
    tl.to(
      targets.stageNodes,
      { opacity: 1, y: 0, scale: 1, duration: 0.8, stagger: 0.085 },
      3.8,
    );
  }

  if (targets.stageFooters.length > 0) {
    tl.to(
      targets.stageFooters,
      {
        opacity: 1,
        y: 0,
        duration: 0.68,
        stagger: 0.06,
        ease: "power3.out",
      },
      3.92,
    );
  }

  return () => {
    isDisposed = true;
    if (fontWaitTimerId !== null) {
      window.clearTimeout(fontWaitTimerId);
      fontWaitTimerId = null;
    }
    window.removeEventListener("resize", onResize);
    tl.kill();
    if (!isCompleted) {
      clearHeroTargets();
      const preloaderTargets = [
        refs.mainCurtain,
        refs.trailCurtain,
        refs.bar,
        ...preloaderItems,
      ].filter((el): el is HTMLElement => el !== null);
      if (preloaderTargets.length > 0) {
        gsap.set(preloaderTargets, { clearProps: "all" });
      }
      if (refs.overlay) {
        refs.overlay.style.pointerEvents = "";
        refs.overlay.style.display = "";
      }
      syncTelemetry(0);
      setScrollLocked(false);
      rootEl.setAttribute("data-intro-state", "done");
    }
  };
}
