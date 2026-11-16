import type { loadGsap } from "../motion/load-gsap";

const CLOSED_HEIGHT = 64;
const RADIUS_CLOSED = 12;
const RADIUS_OPEN = 12;

type GsapInstance = Awaited<ReturnType<typeof loadGsap>>["gsap"];

export type MorphRefs = {
  capsule: HTMLDivElement;
  sheet: HTMLDivElement;
  backdrop: HTMLDivElement;
  barTop: HTMLSpanElement;
  barMid: HTMLSpanElement;
  barBot: HTMLSpanElement;
  menuBtn: HTMLButtonElement | null;
};

/** Applies open/closed styles immediately when reduced-motion is preferred or resetting on desktop. */
export function applyStaticMenuState(
  { capsule, sheet, backdrop, barTop, barMid, barBot, menuBtn }: MorphRefs,
  items: HTMLElement[],
  dividers: HTMLElement[],
  open: boolean,
  isDesktop: boolean,
  restoreFocus: boolean,
) {
  sheet.hidden = !open;
  backdrop.style.opacity = open ? "1" : "0";
  capsule.style.borderRadius = open ? `${RADIUS_OPEN}px` : "";
  capsule.style.height = "";
  capsule.style.transform = "";

  barTop.style.transform = open
    ? "translate3d(0, 0, 0) rotate(45deg)"
    : "translate3d(0, -5px, 0)";
  barMid.style.opacity = open ? "0" : "1";
  barMid.style.transform = open ? "scaleX(0)" : "scaleX(1)";
  barBot.style.transform = open
    ? "translate3d(0, 0, 0) rotate(-45deg)"
    : "translate3d(0, 5px, 0)";

  items.forEach((el) => {
    el.style.opacity = open ? "1" : "";
    el.style.transform = "";
  });
  dividers.forEach((el) => {
    el.style.opacity = open ? "1" : "";
    el.style.transform = "";
  });

  if (open) {
    sheet.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  } else if (restoreFocus && !isDesktop) {
    menuBtn?.focus();
  }
}

/** Builds and starts the GSAP liquid-morph open timeline. */
export function playMenuOpenTimeline(
  gsap: GsapInstance,
  refs: Omit<MorphRefs, "menuBtn">,
  items: HTMLElement[],
  dividers: HTMLElement[],
  isCurrentTimeline: (tl: gsap.core.Timeline) => boolean,
): gsap.core.Timeline {
  const { capsule, sheet, backdrop, barTop, barMid, barBot } = refs;
  const startHeight = capsule.offsetHeight || CLOSED_HEIGHT;
  const startRadius =
    Number.parseFloat(getComputedStyle(capsule).borderTopLeftRadius) || RADIUS_CLOSED;

  sheet.hidden = false;
  gsap.set(capsule, { height: "auto" });
  const targetHeight = capsule.offsetHeight;
  gsap.set(capsule, { height: startHeight, borderRadius: startRadius });

  gsap.set(items, { opacity: 0, y: 14, scale: 0.98 });
  if (dividers.length) {
    gsap.set(dividers, { opacity: 0, scaleX: 0.92, transformOrigin: "center" });
  }

  const tl = gsap.timeline({
    onComplete: () => {
      if (isCurrentTimeline(tl)) {
        gsap.set(capsule, { clearProps: "height,transform" });
        gsap.set(items, { clearProps: "transform" });
        if (dividers.length) gsap.set(dividers, { clearProps: "transform" });
      }
    },
  });

  tl.to(backdrop, { opacity: 1, duration: 0.34, ease: "power2.out" }, 0)
    .to(
      capsule,
      { height: targetHeight, borderRadius: RADIUS_OPEN, duration: 0.54, ease: "expo.out" },
      0,
    )
    .fromTo(
      capsule,
      { scaleX: 0.986, scaleY: 0.972, transformOrigin: "top center" },
      { scaleX: 1, scaleY: 1, duration: 0.58, ease: "back.out(1.45)", force3D: true },
      0,
    )
    .to(barMid, { opacity: 0, scaleX: 0, duration: 0.16, ease: "power2.in" }, 0)
    .to(barTop, { y: 0, rotation: 45, duration: 0.42, ease: "back.out(1.7)", force3D: true }, 0.04)
    .to(barBot, { y: 0, rotation: -45, duration: 0.42, ease: "back.out(1.7)", force3D: true }, 0.04);

  if (dividers.length) {
    tl.to(
      dividers,
      { opacity: 1, scaleX: 1, duration: 0.3, stagger: 0.08, ease: "power2.out" },
      0.12,
    );
  }

  tl.to(
    items,
    { opacity: 1, y: 0, scale: 1, duration: 0.38, stagger: 0.04, ease: "power3.out", force3D: true },
    0.1,
  );

  sheet.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });

  return tl;
}

/** Builds and starts the GSAP liquid-morph close timeline. */
export function playMenuCloseTimeline(
  gsap: GsapInstance,
  refs: MorphRefs,
  items: HTMLElement[],
  dividers: HTMLElement[],
  shouldRestoreFocus: boolean,
  isCurrentTimeline: (tl: gsap.core.Timeline) => boolean,
): gsap.core.Timeline {
  const { capsule, sheet, backdrop, barTop, barMid, barBot, menuBtn } = refs;
  const startHeight = capsule.offsetHeight;

  const tl = gsap.timeline({
    onComplete: () => {
      if (isCurrentTimeline(tl)) {
        sheet.hidden = true;
        gsap.set(capsule, { clearProps: "height,borderRadius,transform" });
        gsap.set(items, { clearProps: "opacity,transform" });
        if (dividers.length) gsap.set(dividers, { clearProps: "opacity,transform" });
        if (shouldRestoreFocus) {
          menuBtn?.focus();
        }
      }
    },
  });

  tl.to(
    items,
    {
      opacity: 0,
      y: -8,
      scale: 0.98,
      duration: 0.18,
      stagger: { each: 0.018, from: "end" },
      ease: "power2.in",
      force3D: true,
    },
    0,
  );

  if (dividers.length) {
    tl.to(dividers, { opacity: 0, duration: 0.14, ease: "power2.in" }, 0);
  }

  tl.fromTo(
    capsule,
    { height: startHeight },
    {
      height: CLOSED_HEIGHT,
      borderRadius: RADIUS_CLOSED,
      scaleX: 1,
      scaleY: 1,
      duration: 0.38,
      ease: "power3.inOut",
      force3D: true,
    },
    0.06,
  )
    .to(backdrop, { opacity: 0, duration: 0.28, ease: "power2.out" }, 0.06)
    .to(barTop, { y: -5, rotation: 0, duration: 0.32, ease: "back.out(1.4)", force3D: true }, 0.06)
    .to(barBot, { y: 5, rotation: 0, duration: 0.32, ease: "back.out(1.4)", force3D: true }, 0.06)
    .to(barMid, { opacity: 1, scaleX: 1, duration: 0.22, ease: "power2.out" }, 0.16);

  return tl;
}

