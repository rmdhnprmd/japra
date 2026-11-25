import { HEADER_OFFSET } from "./tokens";

type ScrollEngine = {
  stop: () => void;
  start: () => void;
  scrollTo: (
    target: HTMLElement | number,
    options?: {
      offset?: number;
      duration?: number;
      immediate?: boolean;
      force?: boolean;
    },
  ) => void;
};

let engine: ScrollEngine | null = null;
let isScrollLocked = false;
let seamArchEndResolver: (() => number) | null = null;

export function setSeamArchEndResolver(resolver: (() => number) | null) {
  seamArchEndResolver = resolver;
}

export function getSeamArchEndY(): number | null {
  if (!seamArchEndResolver) return null;
  const y = seamArchEndResolver();
  return typeof y === "number" && Number.isFinite(y) ? y : null;
}

/** Resolves the pinned seam end offset when `target` points to `#architecture`, or `null`. */
export function resolveArchitectureScrollY(target: Element | string | number): number | null {
  const isArchTarget =
    target instanceof Element
      ? target.id === "architecture"
      : target === "#architecture" || target === "/#architecture";
  return isArchTarget ? getSeamArchEndY() : null;
}

export function registerScrollEngine(next: ScrollEngine | null) {
  engine = next;
  if (engine && isScrollLocked) {
    engine.stop();
  }
}

/** Locks page scroll (preloader & mobile menu sheet). Works with and without Lenis. */
export function setScrollLocked(locked: boolean) {
  isScrollLocked = locked;
  if (engine) {
    if (locked) engine.stop();
    else engine.start();
  }
  document.documentElement.style.overflow = locked ? "hidden" : "";
}

/** Smooth scroll to anchor; falls back to native when Lenis is inactive or not yet loaded. */
export function scrollToTarget(selector: string) {
  const archEndY = resolveArchitectureScrollY(selector);
  if (archEndY !== null) {
    scrollToY(archEndY, 0.85);
    return;
  }
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  if (engine) {
    engine.scrollTo(el, { offset: HEADER_OFFSET, duration: 0.85 });
  } else {
    const top = el.getBoundingClientRect().top + window.scrollY + HEADER_OFFSET;
    window.scrollTo({ top, behavior: "smooth" });
  }
}

/** Smooth scroll to an absolute vertical offset (used by scrubbed GSAP stages). */
export function scrollToY(top: number, duration = 0.7) {
  if (engine) {
    engine.scrollTo(top, { duration });
  } else {
    window.scrollTo({ top, behavior: "smooth" });
  }
}

/** Syncs the active Lenis instance immediately without animation (used on scroll restoration). */
export function syncScrollEngineImmediate(top: number) {
  if (engine) {
    engine.scrollTo(top, { immediate: true, force: true });
  }
}
