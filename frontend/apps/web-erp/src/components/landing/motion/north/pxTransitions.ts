import { createLatch } from "../dom-latch";
import { MQ } from "../tokens";
import { getStableViewportHeight } from "../viewport";
import { setupExitBlindsReveal } from "./pxExitBlinds";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];
type ScrollTriggerInstance = ReturnType<ScrollTriggerClass["create"]>;

type PxTransitionTargets = {
  portal: HTMLElement | null;
  frame: HTMLElement | null;
  curtain: HTMLElement | null;
  curtainBars: HTMLElement[];
  explainerSection: HTMLElement | null;
  wipeTargets: HTMLElement[];
  modulesSection: HTMLElement | null;
  topFade: HTMLElement | null;
};

function createProgressAttrSync(
  el: HTMLElement,
  attr: string,
): (self: ScrollTriggerInstance) => void {
  const sync = createLatch<boolean>((active) => {
    el.toggleAttribute(attr, active);
  }, false);
  return (self) => {
    sync(self.progress > 0 && self.progress < 1);
  };
}

function mountCurtainWipe(
  gsap: GsapInstance,
  trigger: HTMLElement,
  curtain: HTMLElement,
  curtainBars: HTMLElement[],
  syncNavTone: () => void,
  isTouchDevice: boolean,
  start = "top 98%",
  end = "top 18%",
): ScrollTriggerInstance | null {
  const syncCurtainAnim = createProgressAttrSync(curtain, "data-curtain-anim");

  const tween = gsap.fromTo(
    curtainBars,
    { scaleY: 0 },
    {
      scaleY: 1.01,
      ease: "none",
      stagger: { each: 0.06, from: "end" },
      onUpdate: syncNavTone,
      scrollTrigger: {
        trigger,
        start,
        end,
        scrub: isTouchDevice ? 0.18 : true,
        invalidateOnRefresh: true,
        // Runs after pinned stages (CapabilitiesDial 1.5, seam 1.2, architecture 1.0) so pin spacing is settled.
        refreshPriority: 0,
        onUpdate: syncCurtainAnim,
        onRefresh: (self) => {
          syncCurtainAnim(self);
          syncNavTone();
        },
      },
    },
  );

  return tween.scrollTrigger ?? null;
}

function mountPxWipes(
  gsap: GsapInstance,
  wipeTargets: HTMLElement[],
  isTouchDevice: boolean,
): void {
  wipeTargets.forEach((el) => {
    const isHeader = el.getAttribute("data-px-wipe") === "header";
    const syncWipeAnim = createProgressAttrSync(el, "data-wipe-anim");

    gsap.fromTo(
      el,
      { clipPath: "inset(-8px 100% -8px -8px)" },
      {
        clipPath: "inset(-8px -8px -8px -8px)",
        ease: "power2.out",
        scrollTrigger: {
          trigger: el,
          start: isHeader ? "top 92%" : "top 88%",
          end: isHeader ? "top 48%" : "top 40%",
          scrub: isTouchDevice ? 0.2 : true,
          invalidateOnRefresh: true,
          refreshPriority: 0,
          onUpdate: syncWipeAnim,
          onRefresh: syncWipeAnim,
        },
      },
    );
  });
}

function mountTopFade(
  ScrollTrigger: ScrollTriggerClass,
  modulesSection: HTMLElement,
  topFade: HTMLElement,
): void {
  const syncVisible = (self: ScrollTriggerInstance) => {
    topFade.toggleAttribute("data-visible", self.isActive);
  };

  ScrollTrigger.create({
    trigger: modulesSection,
    start: "top top",
    end: () => `bottom ${Math.round(getStableViewportHeight(900) * 1.38)}px`,
    invalidateOnRefresh: true,
    refreshPriority: 0,
    onToggle: syncVisible,
    onRefresh: syncVisible,
  });
}

/**
 * Sets up the Capabilities -> Modules curtain wipe, exit-blinds reveal into
 * `#explainer`, element clip-path wipes, and sticky top fade.
 */
export function setupPxTransition(
  gsap: GsapInstance,
  ScrollTrigger: ScrollTriggerClass,
  {
    portal,
    frame,
    curtain,
    curtainBars,
    explainerSection,
    wipeTargets,
    modulesSection,
    topFade,
  }: PxTransitionTargets,
  syncNavTone: () => void,
  onExitNavUncovered: (uncovered: boolean) => void,
): () => void {
  const isTouchDevice = window.matchMedia(MQ.touch).matches;

  if (portal && curtain && curtainBars.length > 0) {
    mountCurtainWipe(gsap, portal, curtain, curtainBars, syncNavTone, isTouchDevice);
  }

  let cleanupExitReveal: (() => void) | undefined;
  if (portal && frame && explainerSection) {
    cleanupExitReveal = setupExitBlindsReveal(
      gsap,
      ScrollTrigger,
      { portal, frame },
      isTouchDevice,
      syncNavTone,
      onExitNavUncovered,
    );
  }

  mountPxWipes(gsap, wipeTargets, isTouchDevice);

  if (modulesSection && topFade) {
    mountTopFade(ScrollTrigger, modulesSection, topFade);
  }

  return () => {
    cleanupExitReveal?.();
  };
}
