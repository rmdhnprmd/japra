"use client";

import { useCallback } from "react";
import { loadScrollTrigger, scheduleScrollTriggerRefresh } from "./load-gsap";
import { MQ } from "./tokens";
import { useIdleEffect } from "./use-idle-effect";

const NAV_PROBE_Y = 40;
const NAV_COVER_TOP_Y = 14;
const NAV_COVER_BOTTOM_Y = 64;
const NAV_CURTAIN_COVERAGE_THRESHOLD = 0.85;

function setNavToneLight(isLight: boolean) {
  const root = document.documentElement;
  if (isLight) {
    root.setAttribute("data-nav-tone", "light");
  } else {
    root.removeAttribute("data-nav-tone");
  }
}

function isRectCoveringProbe(el: HTMLElement, probeY = NAV_PROBE_Y): boolean {
  const rect = el.getBoundingClientRect();
  return rect.height > 0 && rect.top <= probeY && rect.bottom >= probeY;
}

function isCurtainCoveringNav(
  curtain: HTMLElement,
  curtainBars: HTMLElement[],
  frame: HTMLElement | null,
  getScaleY: (bar: HTMLElement) => number,
): boolean {
  if (curtainBars.length === 0) return false;
  const rect = curtain.getBoundingClientRect();
  if (rect.height <= 0) return false;
  if (rect.bottom < NAV_COVER_TOP_Y || rect.top > NAV_PROBE_Y) return false;

  const barCount = curtainBars.length;
  const barHeight = rect.height / barCount;
  // Span at least one bar below NAV_COVER_TOP_Y so single-bar alignments cannot flicker on tall viewports.
  const bandBottom = Math.max(NAV_COVER_BOTTOM_Y, NAV_COVER_TOP_Y + barHeight);
  const firstIdx = Math.min(
    barCount - 1,
    Math.max(0, Math.floor((NAV_COVER_TOP_Y - rect.top) / barHeight)),
  );
  const lastIdx = Math.min(
    barCount - 1,
    Math.max(firstIdx, Math.floor((bandBottom - rect.top) / barHeight)),
  );

  let coveredPx = 0;
  for (let i = firstIdx; i <= lastIdx; i++) {
    const slotTop = rect.top + i * barHeight;
    const slotBottom = slotTop + barHeight;
    const paintedTop = slotBottom - getScaleY(curtainBars[i]) * barHeight;
    const overlapTop = Math.max(NAV_COVER_TOP_Y, paintedTop);
    const overlapBottom = Math.min(bandBottom, slotBottom);
    if (overlapBottom > overlapTop) {
      coveredPx += overlapBottom - overlapTop;
    }
  }

  if (frame) {
    const frameRect = frame.getBoundingClientRect();
    if (frameRect.height > 0) {
      const overlapTop = Math.max(NAV_COVER_TOP_Y, frameRect.top);
      const overlapBottom = Math.min(bandBottom, frameRect.bottom);
      if (overlapBottom > overlapTop) {
        coveredPx += overlapBottom - overlapTop;
      }
    }
  }

  return coveredPx / (bandBottom - NAV_COVER_TOP_Y) >= NAV_CURTAIN_COVERAGE_THRESHOLD;
}

/**
 * Orchestrates the pxpush.com-inspired Capabilities -> Modules curtain & wipe
 * transition, the north.cloud exit zoom into ExplainerSection, and floating
 * header contrast switching while scrolling over Slate-Silver (#afb8c2).
 */
export function NorthStageController() {
  const start = useCallback(async (isCancelled: () => boolean) => {
    const portal = document.querySelector<HTMLElement>("[data-north-portal]");
    const frame = document.querySelector<HTMLElement>("[data-north-portal-frame]");
    const region = document.querySelector<HTMLElement>("[data-north-region]");
    const curtain = document.querySelector<HTMLElement>("[data-px-curtain]");
    const curtainBars = curtain
      ? Array.from(curtain.querySelectorAll<HTMLElement>("[data-px-curtain-bar]"))
      : [];
    const wipeTargets = Array.from(
      document.querySelectorAll<HTMLElement>("[data-px-wipe]"),
    );
    const modulesSection = document.getElementById("modules");
    const topFade = document.querySelector<HTMLElement>("[data-px-top-fade]");
    const lightZones = Array.from(
      document.querySelectorAll<HTMLElement>("[data-nav-light-zone]"),
    );

    const hasPortal = Boolean(portal && frame && region);
    if (!hasPortal && lightZones.length === 0) return;

    const prefersReduced = window.matchMedia(MQ.reduce).matches;

    if (prefersReduced) {
      const portalTarget = hasPortal ? (frame ?? portal) : null;
      const targets = portalTarget ? [portalTarget, ...lightZones] : lightZones;
      let lastReducedLight: boolean | null = null;
      const checkLightHeader = () => {
        const anyAtHeader = targets.some((el) => isRectCoveringProbe(el));
        if (anyAtHeader !== lastReducedLight) {
          lastReducedLight = anyAtHeader;
          setNavToneLight(anyAtHeader);
        }
      };
      checkLightHeader();
      window.addEventListener("scroll", checkLightHeader, { passive: true });
      window.addEventListener("resize", checkLightHeader, { passive: true });
      return () => {
        window.removeEventListener("scroll", checkLightHeader);
        window.removeEventListener("resize", checkLightHeader);
        setNavToneLight(false);
      };
    }

    const { gsap, ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    let mm: gsap.MatchMedia | undefined;
    const ctx = gsap.context(() => {
      mm = gsap.matchMedia();

      let lastNavLight: boolean | null = null;
      const syncNavTone = () => {
        const isLight =
          (frame ? isRectCoveringProbe(frame) : false) ||
          (curtain
            ? isCurtainCoveringNav(
                curtain,
                curtainBars,
                frame,
                (bar) => Number(gsap.getProperty(bar, "scaleY")) || 0,
              )
            : false) ||
          lightZones.some((zone) => isRectCoveringProbe(zone));

        if (isLight !== lastNavLight) {
          lastNavLight = isLight;
          setNavToneLight(isLight);
        }
      };

      const setupPortalExit = (desktop: boolean) => {
        if (!portal || !frame || !region) return;
        const exitScale = desktop ? 0.92 : 0.96;
        const exitRadius = desktop ? 28 : 20;

        gsap.fromTo(
          frame,
          { scale: 1, borderRadius: 0 },
          {
            scale: exitScale,
            borderRadius: exitRadius,
            ease: "none",
            immediateRender: false,
            onUpdate: syncNavTone,
            scrollTrigger: {
              trigger: portal,
              start: "bottom 75%",
              end: "bottom 15%",
              scrub: 0.22,
              invalidateOnRefresh: true,
              refreshPriority: 0,
              onRefresh: syncNavTone,
            },
          },
        );
      };

      const setupPxTransition = () => {
        if (portal && curtain && curtainBars.length > 0) {
          let lastCurtainAnim = false;
          const syncCurtainAnim = (active: boolean) => {
            if (active === lastCurtainAnim) return;
            lastCurtainAnim = active;
            curtain.toggleAttribute("data-curtain-anim", active);
          };

          gsap.fromTo(
            curtainBars,
            { scaleY: 0 },
            {
              scaleY: 1.01,
              ease: "none",
              stagger: { each: 0.06, from: "end" },
              onUpdate: syncNavTone,
              scrollTrigger: {
                trigger: portal,
                start: "top 98%",
                end: "top 18%",
                scrub: 0.18,
                invalidateOnRefresh: true,
                // Runs after CapabilitiesDial pin (1.5) so pin spacing is settled.
                refreshPriority: 0,
                onUpdate: (self) => {
                  syncCurtainAnim(self.progress > 0 && self.progress < 1);
                },
                onRefresh: (self) => {
                  syncCurtainAnim(self.progress > 0 && self.progress < 1);
                  syncNavTone();
                },
              },
            },
          );
        }

        wipeTargets.forEach((el) => {
          const isHeader = el.getAttribute("data-px-wipe") === "header";
          let lastWipeAnim = false;
          const syncWipeAnim = (active: boolean) => {
            if (active === lastWipeAnim) return;
            lastWipeAnim = active;
            el.toggleAttribute("data-wipe-anim", active);
          };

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
                scrub: 0.2,
                invalidateOnRefresh: true,
                refreshPriority: 0,
                onUpdate: (self) => {
                  syncWipeAnim(self.progress > 0 && self.progress < 1);
                },
                onRefresh: (self) => {
                  syncWipeAnim(self.progress > 0 && self.progress < 1);
                },
              },
            },
          );
        });

        if (modulesSection && topFade) {
          ScrollTrigger.create({
            trigger: modulesSection,
            start: "top top",
            end: "bottom 25%",
            invalidateOnRefresh: true,
            refreshPriority: 0,
            onToggle: (self) => {
              topFade.toggleAttribute("data-visible", self.isActive);
            },
            onRefresh: (self) => {
              topFade.toggleAttribute("data-visible", self.isActive);
            },
          });
        }
      };

      if (hasPortal) {
        mm.add(`${MQ.motion} and ${MQ.desktop}`, () => setupPortalExit(true));
        mm.add(`${MQ.motion} and ${MQ.mobileAndTablet}`, () => setupPortalExit(false));
        mm.add(MQ.motion, setupPxTransition);
      }

      ScrollTrigger.create({
        start: 0,
        end: "max",
        invalidateOnRefresh: true,
        refreshPriority: 0,
        onUpdate: syncNavTone,
        onRefresh: syncNavTone,
      });

      syncNavTone();
    });

    scheduleScrollTriggerRefresh(ScrollTrigger);

    return () => {
      mm?.revert();
      ctx.revert();
      curtain?.removeAttribute("data-curtain-anim");
      topFade?.removeAttribute("data-visible");
      wipeTargets.forEach((el) => {
        el.removeAttribute("data-wipe-anim");
        el.style.clipPath = "";
      });
      setNavToneLight(false);
    };
  }, []);

  useIdleEffect(start, { fallbackMs: 120, respectReducedMotion: false });

  return null;
}
