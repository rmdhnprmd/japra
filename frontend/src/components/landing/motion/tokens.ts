/** Motion tokens shared by every GSAP timeline (mirrors the CSS --ease-* / --dur-* tokens). */
export const EASE = {
  out: "power3.out",
  expo: "expo.out",
  inOut: "power2.inOut",
} as const;

export const DUR = {
  fast: 0.2,
  base: 0.6,
  slow: 0.9,
} as const;

export const HEADER_OFFSET = -80;

export const ARCH_PIN = {
  stepsVh: 2.1,
  exitRevealVh: 0.72,
  mobileExitRevealVh: 0.78,
  mobileOverlapSvhs: 78,
  desktopOverlapSvhs: 72,
} as const;

export const MQ = {
  motion: "(prefers-reduced-motion: no-preference)",
  reduce: "(prefers-reduced-motion: reduce)",
  touch: "(hover: none) and (pointer: coarse)",
  desktop: "(min-width: 1024px)",
  tablet: "(min-width: 640px) and (max-width: 1023px)",
  mobile: "(max-width: 639px)",
  mobileAndTablet: "(max-width: 1023px)",
} as const;

