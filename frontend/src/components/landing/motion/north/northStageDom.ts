export type NorthStageDom = {
  portal: HTMLElement | null;
  frame: HTMLElement | null;
  region: HTMLElement | null;
  curtain: HTMLElement | null;
  curtainBars: HTMLElement[];
  wipeTargets: HTMLElement[];
  modulesSection: HTMLElement | null;
  archSection: HTMLElement | null;
  explainerSection: HTMLElement | null;
  seamTargets: {
    pinEl: HTMLElement | null;
    modulesEl: HTMLElement | null;
    modulesClipEl: HTMLElement | null;
    archEl: HTMLElement | null;
    archClipEl: HTMLElement | null;
    chromeEl: HTMLElement | null;
  };
  topFade: HTMLElement | null;
  lightZones: HTMLElement[];
};

/** Queries all DOM nodes orchestrated by `NorthStageController`. */
export function queryNorthStageDom(): NorthStageDom {
  const portal = document.querySelector<HTMLElement>("[data-north-portal]");
  const frame = document.querySelector<HTMLElement>("[data-north-portal-frame]");
  const region = document.querySelector<HTMLElement>("[data-north-region]");
  const curtain = document.querySelector<HTMLElement>("[data-px-curtain]");
  const curtainBars = curtain
    ? Array.from(curtain.querySelectorAll<HTMLElement>("[data-px-curtain-bar]"))
    : [];
  const wipeTargets = Array.from(document.querySelectorAll<HTMLElement>("[data-px-wipe]"));
  const modulesSection = document.getElementById("modules");
  const archSection = document.getElementById("architecture");
  const explainerSection = document.getElementById("explainer");
  const seamPinEl = document.querySelector<HTMLElement>("[data-seam-pin]");
  const seamModulesClip = document.querySelector<HTMLElement>("[data-seam-modules-clip]");
  const seamArchClip = document.querySelector<HTMLElement>("[data-seam-arch-clip]");
  const seamChrome = document.querySelector<HTMLElement>("[data-seam-chrome]");
  const topFade = document.querySelector<HTMLElement>("[data-px-top-fade]");
  const lightZones = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-light-zone]"));

  return {
    portal,
    frame,
    region,
    curtain,
    curtainBars,
    wipeTargets,
    modulesSection,
    archSection,
    explainerSection,
    seamTargets: {
      pinEl: seamPinEl,
      modulesEl: modulesSection,
      modulesClipEl: seamModulesClip,
      archEl: archSection,
      archClipEl: seamArchClip,
      chromeEl: seamChrome,
    },
    topFade,
    lightZones,
  };
}

/** Resets inline clip/pointer styles and transient animation attributes on unmount. */
export function resetNorthStageDom({
  curtain,
  frame,
  topFade,
  wipeTargets,
}: Pick<NorthStageDom, "curtain" | "frame" | "topFade" | "wipeTargets">): void {
  curtain?.removeAttribute("data-curtain-anim");
  frame?.removeAttribute("data-exit-anim");
  if (frame) {
    frame.style.clipPath = "";
    frame.style.visibility = "";
    frame.style.pointerEvents = "";
  }
  document.documentElement.removeAttribute("data-exit-reveal-ready");
  topFade?.removeAttribute("data-visible");
  wipeTargets.forEach((el) => {
    el.removeAttribute("data-wipe-anim");
    el.style.clipPath = "";
  });
}

