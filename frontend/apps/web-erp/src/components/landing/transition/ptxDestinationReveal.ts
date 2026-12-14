import { MQ } from "../motion/tokens";
import { PTX_CONFIG } from "./ptxTypes";

type GsapInstance = typeof import("gsap")["gsap"];

export type PtxRevealTargets = {
  heading: HTMLElement | null;
  subElements: HTMLElement[];
  cardElements: HTMLElement[];
};

const MOBILE_PHONE_MQ = "(max-width: 809.98px)";

/**
 * Queries cohesive above-the-fold elements on the newly mounted route (`/`, `/about`, `/pricing`, `/docs`, `/login`, `/signup`)
 * so they can be primed right before the burn reveal and animated cleanly at 55% (`605ms`).
 */
export function queryDestinationRevealTargets(): PtxRevealTargets {
  if (typeof document === "undefined") {
    return { heading: null, subElements: [], cardElements: [] };
  }

  const vh = window.innerHeight || 900;
  const maxFoldY = vh * 0.94;

  const isInFold = (el: HTMLElement | null): el is HTMLElement => {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.height > 0 && rect.top < maxFoldY && rect.bottom > 0;
  };

  // Primary display H1 across /, /about, /pricing, /docs, /login, and /signup
  const rawHeading =
    document.querySelector<HTMLElement>("#hero-title") ??
    document.querySelector<HTMLElement>("#about-title") ??
    document.querySelector<HTMLElement>("#pricing-title") ??
    document.querySelector<HTMLElement>("#docs-title") ??
    document.querySelector<HTMLElement>("main h1");

  const heading = isInFold(rawHeading) ? rawHeading : null;

  const subElements: HTMLElement[] = [];
  const cardElements: HTMLElement[] = [];

  if (document.getElementById("hero-section")) {
    const heroSub = document.querySelector<HTMLElement>(
      "#hero-section [data-intro='subhead']",
    );
    const heroCtas = document.querySelector<HTMLElement>(
      "#hero-section [data-hero-float='ctas']",
    );
    if (isInFold(heroSub)) subElements.push(heroSub);
    if (isInFold(heroCtas)) cardElements.push(heroCtas);
  } else if (document.getElementById("about")) {
    const aboutGrid = document.querySelector<HTMLElement>(
      "#about .bp-container > .grid",
    );
    if (isInFold(aboutGrid)) cardElements.push(aboutGrid);
  } else if (document.getElementById("pricing")) {
    const pricingIntroGrid = document.querySelector<HTMLElement>(
      "#pricing .bp-container > .grid",
    );
    const pricingTierGrid = document.querySelector<HTMLElement>(
      "#pricing .bp-container > .mt-10.grid",
    );
    if (isInFold(pricingIntroGrid)) subElements.push(pricingIntroGrid);
    if (isInFold(pricingTierGrid)) cardElements.push(pricingTierGrid);
  } else if (document.getElementById("docs-page")) {
    const docsSubs = Array.from(
      document.querySelectorAll<HTMLElement>("#docs-page [data-ptx-sub]"),
    );
    const docsBlocks = Array.from(
      document.querySelectorAll<HTMLElement>("#docs-page [data-ptx-block]"),
    );
    docsSubs.forEach((el) => {
      if (isInFold(el)) subElements.push(el);
    });
    docsBlocks.forEach((el) => {
      if (isInFold(el)) cardElements.push(el);
    });
  } else {
    // /login and /signup auth workspaces
    const authEyebrow = document.querySelector<HTMLElement>("main [data-ptx-eyebrow]");
    const authSub = document.querySelector<HTMLElement>("main h1 + p");
    const authForm = document.querySelector<HTMLElement>("main form");
    if (isInFold(authEyebrow)) subElements.push(authEyebrow);
    if (isInFold(authSub)) subElements.push(authSub);
    if (isInFold(authForm)) cardElements.push(authForm);
  }

  return {
    heading,
    subElements,
    cardElements,
  };
}

/**
 * Sets initial pre-reveal state on the destination page's above-the-fold elements
 * right as the new route mounts inside `startViewTransition` (or behind the grain cover).
 */
export function primeDestinationRevealState(
  gsap: GsapInstance,
  targets: PtxRevealTargets,
): void {
  if (typeof window !== "undefined" && window.matchMedia(MQ.reduce).matches) {
    return;
  }

  const { heading, subElements, cardElements } = targets;
  const blurEl = document.getElementById("japra-ptx-liquid-blur");
  const matrixEl = document.getElementById("japra-ptx-liquid-matrix");

  if (heading && blurEl && matrixEl) {
    const fontSize = parseFloat(window.getComputedStyle(heading).fontSize) || 48;
    const maxBlur = Math.max(2, Math.min(26, fontSize * 0.22));
    blurEl.setAttribute("stdDeviation", maxBlur.toFixed(2));
    matrixEl.setAttribute(
      "values",
      "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 6 -2.02",
    );
    heading.style.filter = "url(#japra-ptx-liquid-filter)";
    heading.style.color = "color-mix(in srgb, #d591fe 96%, currentColor)";
    heading.style.willChange = "filter, color";
  }

  if (subElements.length > 0) {
    gsap.set(subElements, {
      opacity: 0,
      y: 16,
      willChange: "transform, opacity",
    });
  }

  if (cardElements.length > 0) {
    gsap.set(cardElements, {
      opacity: 0,
      y: 20,
      willChange: "transform, opacity",
    });
  }
}

/**
 * Runs Melon Studio's 55% destination reveal choreography (`modules 89278 & 74759`):
 * 1. Liquid / Ink Typography Condensation on the primary `<h1>` (`1.3s`, `sine.out`, exponential blur decay `(1 - t)^1.6`)
 *    morphing from Nebula Lavender `#d591fe` liquid blob into crisp letterforms, then stripping the SVG filter completely.
 * 2. Responsive staggered rise on eyebrow/subhead lines (`1.0s`, `power3.out`, `0.11s` desktop / `0.09s` mobile)
 *    and blueprint cards/form elements (`0.9s`, `expo.out`, `0.08s` stagger).
 * Includes a hard failsafe timeout so elements can never remain stranded in a blurred or hidden state.
 */
export function playDestinationReveal(
  gsap: GsapInstance,
  targets: PtxRevealTargets,
): () => void {
  if (typeof window !== "undefined" && window.matchMedia(MQ.reduce).matches) {
    clearDestinationRevealStyles(gsap, targets);
    return () => {};
  }

  const { heading, subElements, cardElements } = targets;
  const isPhone =
    typeof window !== "undefined" && window.matchMedia(MOBILE_PHONE_MQ).matches;
  const blurEl = document.getElementById("japra-ptx-liquid-blur");
  const matrixEl = document.getElementById("japra-ptx-liquid-matrix");

  const tl = gsap.timeline({
    onComplete: () => {
      window.clearTimeout(failsafeTimerId);
      clearDestinationRevealStyles(gsap, targets);
    },
  });

  if (heading && blurEl && matrixEl) {
    const fontSize = parseFloat(window.getComputedStyle(heading).fontSize) || 48;
    const maxBlur = Math.max(2, Math.min(26, fontSize * 0.22));
    const state = { t: 0 };

    tl.to(
      state,
      {
        t: 1,
        duration: PTX_CONFIG.reveal.liquidDurationSec,
        ease: PTX_CONFIG.reveal.liquidEase,
        onUpdate: () => {
          const decay = Math.pow(1 - state.t, 1.6);
          const L = maxBlur * decay;
          const A = 24 - 18 * (L / maxBlur);
          const B = 0.5 - A * 0.42;

          blurEl.setAttribute("stdDeviation", L.toFixed(2));
          matrixEl.setAttribute(
            "values",
            `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${A.toFixed(2)} ${B.toFixed(2)}`,
          );

          const mixPct = Math.round(decay * 100);
          if (mixPct > 2) {
            heading.style.color = `color-mix(in srgb, #d591fe ${mixPct}%, currentColor)`;
          } else {
            heading.style.color = "";
          }
        },
        onComplete: () => {
          blurEl.setAttribute("stdDeviation", "0");
          heading.style.filter = "";
          heading.style.color = "";
          heading.style.willChange = "";
        },
      },
      0,
    );
  }

  if (subElements.length > 0) {
    tl.to(
      subElements,
      {
        opacity: 1,
        y: 0,
        duration: PTX_CONFIG.reveal.linesDurationSec,
        ease: "power3.out",
        stagger: isPhone
          ? PTX_CONFIG.reveal.linesStaggerMobileSec
          : PTX_CONFIG.reveal.linesStaggerDesktopSec,
        clearProps: "transform,opacity,willChange",
      },
      0.04,
    );
  }

  if (cardElements.length > 0) {
    tl.to(
      cardElements,
      {
        opacity: 1,
        y: 0,
        duration: PTX_CONFIG.reveal.blocksDurationSec,
        ease: "expo.out",
        stagger: PTX_CONFIG.reveal.blocksStaggerSec,
        clearProps: "transform,opacity,willChange",
      },
      0.08,
    );
  }

  const failsafeTimerId = window.setTimeout(() => {
    tl.kill();
    clearDestinationRevealStyles(gsap, targets);
  }, (PTX_CONFIG.reveal.liquidDurationSec + 0.65) * 1000);

  return () => {
    window.clearTimeout(failsafeTimerId);
    tl.kill();
    clearDestinationRevealStyles(gsap, targets);
  };
}

export function clearDestinationRevealStyles(
  gsap: GsapInstance,
  targets: PtxRevealTargets,
): void {
  const { heading, subElements, cardElements } = targets;
  const blurEl = document.getElementById("japra-ptx-liquid-blur");
  if (blurEl) {
    blurEl.setAttribute("stdDeviation", "0");
  }
  if (heading) {
    heading.style.filter = "";
    heading.style.color = "";
    heading.style.willChange = "";
  }
  if (subElements.length > 0) {
    gsap.set(subElements, { clearProps: "transform,opacity,willChange" });
  }
  if (cardElements.length > 0) {
    gsap.set(cardElements, { clearProps: "transform,opacity,willChange" });
  }
}
