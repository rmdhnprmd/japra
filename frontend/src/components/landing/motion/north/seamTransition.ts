import { createLatch } from "../dom-latch";
import { setSeamArchEndResolver } from "../scroll-control";
import { MQ } from "../tokens";
import { getStableViewportHeight } from "../viewport";
import { clearSeamStyles, createChromePainter, SEAM_READY_ATTR } from "./seamChrome";
import { measureSeamMetrics, type SeamTargets } from "./seamMetrics";
import { renderSeamFrame } from "./seamRender";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];

export type { SeamTargets } from "./seamMetrics";
export { clearSeamStyles } from "./seamChrome";

const SHORT_LANDSCAPE_MQ = "(max-height: 519px)";

/**
 * Sets up the unified `#modules` → `#architecture` blueprint seam transition:
 * - Phase 1 (unpinned lead-in): wipes the top shutter down to `MOD_01`'s existing top border without drawing an extra line.
 * - Phase 2–4 (pinned handover): 4 corners shrink in sync to center reticle, swap to `#architecture`,
 *   then expand symmetrically to unveil `#architecture` across `100svh`.
 * - Short landscape viewports (`max-height: 519px`) fall back to an unpinned wipe without overlap.
 */
export function setupSeamTransition(
  gsap: GsapInstance,
  ScrollTrigger: ScrollTriggerClass,
  targets: SeamTargets,
  syncNavTone: () => void,
  onStageReady: () => void,
): () => void {
  const { pinEl, modulesEl, modulesClipEl, archEl, archClipEl, chromeEl } = targets;
  if (!pinEl || !modulesEl || !modulesClipEl || !archEl || !archClipEl || !chromeEl) {
    onStageReady();
    return () => {};
  }

  const paintChrome = createChromePainter(chromeEl);
  const syncAnimLatch = createLatch<boolean>((active) => {
    modulesClipEl.toggleAttribute("data-seam-anim", active);
    archClipEl.toggleAttribute("data-seam-anim", active);
    chromeEl.toggleAttribute("data-seam-anim", active);
  }, false);

  const mm = gsap.matchMedia();

  const mountPinnedSeam = (isDesktop: boolean) => {
    document.documentElement.setAttribute(SEAM_READY_ATTR, "true");

    const isTouchDevice = window.matchMedia(MQ.touch).matches;
    const useTransformPin = isDesktop && !isTouchDevice;
    const getStableVh = () => getStableViewportHeight(900);

    let metrics = measureSeamMetrics(
      pinEl,
      modulesEl,
      modulesClipEl,
      archClipEl,
      isDesktop,
      getStableVh(),
    );
    let leadProgress = 0;
    let pinProgress = 0;
    let isStickyFrozen = false;

    const getStickyStackItems = (): HTMLElement[] => {
      const stackEl = modulesClipEl.querySelector<HTMLElement>("[data-modules-stack]");
      if (!stackEl || stackEl.children.length < 2) return [];
      return Array.from(stackEl.children).slice(0, -1) as HTMLElement[];
    };

    const applyStickyFreeze = (frozen: boolean) => {
      if (!useTransformPin) return;
      if (frozen === isStickyFrozen) return;
      isStickyFrozen = frozen;

      const items = getStickyStackItems();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (frozen) {
          const deltaY = metrics.stickyFreezeDeltas[i] ?? 0;
          item.setAttribute("data-seam-frozen", "true");
          item.style.position = "relative";
          item.style.top = "0px";
          item.style.transform = `translate3d(0, ${deltaY.toFixed(2)}px, 0)`;
        } else {
          item.removeAttribute("data-seam-frozen");
          item.style.position = "sticky";
          if (Number.isFinite(metrics.stickyTops[i])) {
            item.style.top = `${metrics.stickyTops[i]}px`;
          }
          item.style.transform = "";
        }
      }
    };

    const syncChromeTop = () => {
      chromeEl.style.top = `${Math.max(0, metrics.modulesH - metrics.vh)}px`;
      chromeEl.style.height = `${metrics.vh}px`;
    };

    const renderSeam = () => {
      renderSeamFrame({
        metrics,
        leadProgress,
        pinProgress,
        modulesClipEl,
        archClipEl,
        paintChrome,
        syncAnimLatch,
        syncStickyFreeze: applyStickyFreeze,
      });
    };

    syncChromeTop();

    const leadTrigger = ScrollTrigger.create({
      trigger: pinEl,
      start: () =>
        `top+=${Math.max(0, metrics.modulesH - metrics.vh - metrics.leadDist)} top`,
      end: () => `top+=${Math.max(0, metrics.modulesH - metrics.vh)} top`,
      scrub: true,
      invalidateOnRefresh: true,
      refreshPriority: 1.25,
      onRefreshInit: () => {
        applyStickyFreeze(false);
        metrics = measureSeamMetrics(
          pinEl,
          modulesEl,
          modulesClipEl,
          archClipEl,
          isDesktop,
          getStableVh(),
        );
        syncChromeTop();
      },
      onUpdate: (self) => {
        leadProgress = self.progress;
        renderSeam();
      },
      onRefresh: (self) => {
        leadProgress = self.progress;
        renderSeam();
      },
    });

    const pinTrigger = ScrollTrigger.create({
      trigger: pinEl,
      start: () => `top+=${Math.max(0, metrics.modulesH - metrics.vh)} top`,
      end: () => `+=${metrics.pinDist}`,
      pin: true,
      // Use compositor-locked fixed pinning on mobile/touch (where Lenis is off) to prevent
      // scroll-transform jitter; desktop keeps transform pinning for nested `#architecture-pin`.
      pinType: useTransformPin ? "transform" : "fixed",
      pinSpacing: true,
      anticipatePin: 1,
      // Keep 1:1 with `leadTrigger` (`scrub: true`) so Phase 1 <-> Phase 2 never races or double-damps Lenis.
      scrub: true,
      invalidateOnRefresh: true,
      refreshPriority: 1.2,
      onUpdate: (self) => {
        pinProgress = self.progress;
        renderSeam();
        syncNavTone();
      },
      onRefresh: (self) => {
        pinProgress = self.progress;
        syncChromeTop();
        renderSeam();
        syncNavTone();
      },
    });

    setSeamArchEndResolver(() => Math.round(pinTrigger.end + 2));

    renderSeam();
    onStageReady();

    return () => {
      applyStickyFreeze(false);
      leadTrigger.kill();
      pinTrigger.kill();
      clearSeamStyles(targets);
    };
  };

  mm.add(`${MQ.motion} and ${MQ.desktop} and (min-height: 520px)`, () =>
    mountPinnedSeam(true),
  );

  mm.add(`${MQ.motion} and ${MQ.mobileAndTablet} and (min-height: 520px)`, () =>
    mountPinnedSeam(false),
  );

  // Ultra-short landscape phone fallback: unpinned lightweight wipe without -100svh overlap
  mm.add(`${MQ.motion} and ${SHORT_LANDSCAPE_MQ}`, () => {
    clearSeamStyles(targets);

    const wipeTween = gsap.fromTo(
      archClipEl,
      { clipPath: "inset(14% 8% 14% 8%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        ease: "power2.out",
        scrollTrigger: {
          trigger: archEl,
          start: "top 88%",
          end: "top 35%",
          scrub: 0.2,
          invalidateOnRefresh: true,
          refreshPriority: 1.2,
          onLeave: () => {
            archClipEl.style.clipPath = "";
          },
        },
      },
    );

    onStageReady();

    return () => {
      wipeTween.kill();
      clearSeamStyles(targets);
    };
  });

  mm.add(MQ.reduce, () => {
    clearSeamStyles(targets);
    onStageReady();
  });

  return () => {
    mm.revert();
    clearSeamStyles(targets);
  };
}
