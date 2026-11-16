import type { loadGsap } from "../motion/load-gsap";

export const CHEVRON_DOWN_D = "M6 9L12 15L18 9";
export const CHEVRON_UP_D = "M6 15L12 9L18 15";
const RADIUS_CLOSED = 28;
const RADIUS_OPEN = 24;

type GsapInstance = Awaited<ReturnType<typeof loadGsap>>["gsap"];

export interface DetailsMorphTargets {
  details: HTMLDetailsElement;
  summary: HTMLElement;
  inner: HTMLDivElement;
  path: SVGPathElement;
}

export interface DetailsMorphStateRefs {
  tlRef: { current: gsap.core.Timeline | null };
  isClosingRef: { current: boolean };
}

/** Toggles `<details>` immediately without animation when reduced motion is preferred. */
export function applyInstantDetailsToggle(
  { details, path }: Pick<DetailsMorphTargets, "details" | "path">,
  { tlRef, isClosingRef }: DetailsMorphStateRefs,
): void {
  tlRef.current?.kill();
  tlRef.current = null;
  const nextOpen = !details.open;
  details.open = nextOpen;
  isClosingRef.current = false;
  details.style.height = "";
  details.style.borderRadius = nextOpen ? `${RADIUS_OPEN}px` : "";
  details.style.transform = "";
  path.setAttribute("d", nextOpen ? CHEVRON_UP_D : CHEVRON_DOWN_D);
}

/** Plays the GSAP liquid-morph open timeline for `<details>` and staggers table rows in. */
export function playDetailsOpenMorph(
  gsap: GsapInstance,
  { details, inner, path }: Pick<DetailsMorphTargets, "details" | "inner" | "path">,
  { tlRef, isClosingRef }: DetailsMorphStateRefs,
): void {
  const rows = Array.from(inner.querySelectorAll<HTMLElement>("tr"));
  isClosingRef.current = false;
  const startHeight = details.offsetHeight;
  const startRadius =
    Number.parseFloat(getComputedStyle(details).borderTopLeftRadius) || RADIUS_CLOSED;

  if (!details.open) {
    details.open = true;
  }
  gsap.set(details, { height: "auto" });
  const targetHeight = details.offsetHeight;
  gsap.set(details, { height: startHeight, borderRadius: startRadius });
  gsap.set(rows, { opacity: 0, y: 12 });

  const tl = gsap.timeline({
    onComplete: () => {
      if (tlRef.current === tl) {
        tlRef.current = null;
        gsap.set(details, { clearProps: "height,transform" });
        gsap.set(rows, { clearProps: "transform" });
      }
    },
  });
  tlRef.current = tl;

  tl.to(
    details,
    {
      height: targetHeight,
      borderRadius: RADIUS_OPEN,
      duration: 0.54,
      ease: "expo.out",
    },
    0,
  )
    .fromTo(
      details,
      { scaleX: 0.992, scaleY: 0.974, transformOrigin: "top center" },
      { scaleX: 1, scaleY: 1, duration: 0.56, ease: "back.out(1.4)", force3D: true },
      0,
    )
    .to(
      path,
      {
        attr: { d: CHEVRON_UP_D },
        duration: 0.42,
        ease: "back.out(1.8)",
      },
      0,
    )
    .to(
      rows,
      {
        opacity: 1,
        y: 0,
        duration: 0.36,
        stagger: 0.024,
        ease: "power3.out",
        force3D: true,
      },
      0.08,
    );
}

/** Plays the GSAP liquid-morph close timeline for `<details>` and collapses table rows. */
export function playDetailsCloseMorph(
  gsap: GsapInstance,
  { details, summary, inner, path }: DetailsMorphTargets,
  { tlRef, isClosingRef }: DetailsMorphStateRefs,
): void {
  const rows = Array.from(inner.querySelectorAll<HTMLElement>("tr"));
  isClosingRef.current = true;
  const startHeight = details.offsetHeight;
  const borderY = details.offsetHeight - details.clientHeight;
  const closedHeight = summary.offsetHeight + borderY;

  const tl = gsap.timeline({
    onComplete: () => {
      if (tlRef.current === tl) {
        tlRef.current = null;
        details.open = false;
        isClosingRef.current = false;
        gsap.set(details, { clearProps: "height,borderRadius,transform" });
        gsap.set(rows, { clearProps: "opacity,transform" });
      }
    },
  });
  tlRef.current = tl;

  tl.to(
    rows,
    {
      opacity: 0,
      y: -6,
      duration: 0.16,
      stagger: { each: 0.012, from: "end" },
      ease: "power2.in",
      force3D: true,
    },
    0,
  )
    .fromTo(
      details,
      { height: startHeight },
      {
        height: closedHeight,
        borderRadius: RADIUS_CLOSED,
        scaleX: 1,
        scaleY: 1,
        duration: 0.38,
        ease: "power3.inOut",
        force3D: true,
      },
      0.05,
    )
    .to(
      path,
      {
        attr: { d: CHEVRON_DOWN_D },
        duration: 0.34,
        ease: "back.out(1.5)",
      },
      0.05,
    );
}

