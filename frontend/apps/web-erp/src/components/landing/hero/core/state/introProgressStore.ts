export type IntroPoseId = "aphrodite" | "medusa" | "ascension" | "knot";

export type IntroModelMeta = {
  index: number;
  id: IntroPoseId;
  code: string;
  label: string;
};

export const INTRO_POSES: readonly IntroModelMeta[] = [
  { index: 0, id: "aphrodite", code: "01", label: "APHRODITE" },
  { index: 1, id: "medusa", code: "02", label: "MEDUSA" },
  { index: 2, id: "ascension", code: "03", label: "ASCENSION" },
  { index: 3, id: "knot", code: "04", label: "HERO CORE" },
] as const;

export type HeroIntroProgress = {
  load: number;
  reveal: number;
};

let introLoadValue = 0;
let introRevealValue = 0;
let introActiveValue = false;
const introProgressListeners = new Set<(progress: HeroIntroProgress) => void>();
const introActiveListeners = new Set<(active: boolean) => void>();

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Updates Act 1 counter (`load: 0 -> 1`) and post-100% reveal (`reveal: 0 -> 1`) progress. */
export function setHeroIntroProgress(load: number, reveal = 0) {
  const nextLoad = clamp01(load);
  const nextReveal = clamp01(reveal);
  if (nextLoad === introLoadValue && nextReveal === introRevealValue) return;
  introLoadValue = nextLoad;
  introRevealValue = nextReveal;
  const snapshot: HeroIntroProgress = { load: nextLoad, reveal: nextReveal };
  introProgressListeners.forEach((listener) => listener(snapshot));
}

export function getHeroIntroProgress(): HeroIntroProgress {
  return { load: introLoadValue, reveal: introRevealValue };
}

/** Tracks whether Act 1 (Loader) currently owns the shared WebGL stage. */
export function setHeroIntroActive(active: boolean) {
  if (active === introActiveValue) return;
  introActiveValue = active;
  introActiveListeners.forEach((listener) => listener(active));
}

export function isHeroIntroActive(): boolean {
  return introActiveValue;
}

export function subscribeHeroIntroProgress(
  listener: (progress: HeroIntroProgress) => void,
): () => void {
  introProgressListeners.add(listener);
  return () => {
    introProgressListeners.delete(listener);
  };
}

export function subscribeHeroIntroActive(listener: (active: boolean) => void): () => void {
  introActiveListeners.add(listener);
  return () => {
    introActiveListeners.delete(listener);
  };
}

