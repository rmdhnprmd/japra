type ScrollTriggerModule = typeof import("gsap/ScrollTrigger");
type ScrollTriggerBundle = {
  gsap: typeof import("gsap")["gsap"];
  ScrollTrigger: ScrollTriggerModule["ScrollTrigger"];
};
type SplitTextModule = typeof import("gsap/SplitText");
type SplitTextBundle = {
  gsap: typeof import("gsap")["gsap"];
  SplitText: SplitTextModule["SplitText"];
};

let gsapPromise: Promise<typeof import("gsap")> | null = null;
let scrollTriggerPromise: Promise<ScrollTriggerBundle> | null = null;
let splitTextPromise: Promise<SplitTextBundle> | null = null;
let refreshDebounceTimerId: number | null = null;
let refreshRafId: number | null = null;
let fontsRefreshBound = false;
let introRefreshBound = false;

export function isIntroActiveInDom(): boolean {
  if (typeof document === "undefined") return false;
  const state = document.documentElement.getAttribute("data-intro-state");
  return state === "pending" || state === "running";
}

/** Invokes `onDone` once Act 1 intro leaves `"pending"`/`"running"`, returning a cleanup callback. */
export function onIntroDoneOnce(onDone: () => void): () => void {
  if (!isIntroActiveInDom()) {
    onDone();
    return () => {};
  }

  let finished = false;
  let observer: MutationObserver | null = null;

  const cleanup = () => {
    window.removeEventListener("japra:intro-complete", check);
    observer?.disconnect();
    observer = null;
  };

  const check = () => {
    if (finished || isIntroActiveInDom()) return;
    finished = true;
    cleanup();
    onDone();
  };

  window.addEventListener("japra:intro-complete", check);
  observer = new MutationObserver(check);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-intro-state"],
  });

  return () => {
    finished = true;
    cleanup();
  };
}

/** Lazily load and cache the GSAP module on demand so it stays out of initial critical bundles. */
export function loadGsap() {
  if (!gsapPromise) {
    gsapPromise = import("gsap");
  }
  return gsapPromise;
}

/** Lazily load, cache, and register GSAP ScrollTrigger once across all scroll islands. */
export function loadScrollTrigger() {
  if (!scrollTriggerPromise) {
    scrollTriggerPromise = Promise.all([loadGsap(), import("gsap/ScrollTrigger")]).then(
      ([{ gsap }, { ScrollTrigger }]) => {
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.config({ ignoreMobileResize: true });
        return { gsap, ScrollTrigger };
      },
    );
  }
  return scrollTriggerPromise;
}

/** Lazily load, cache, and register GSAP SplitText for masked line-by-line hero reveals. */
export function loadSplitText() {
  if (!splitTextPromise) {
    splitTextPromise = Promise.all([loadGsap(), import("gsap/SplitText")]).then(
      ([{ gsap }, { SplitText }]) => {
        gsap.registerPlugin(SplitText);
        return { gsap, SplitText };
      },
    );
  }
  return splitTextPromise;
}

/**
 * Debounces and coalesces `ScrollTrigger.refresh()` across independent islands, resize bursts,
 * and font loading into at most one pass per burst.
 */
export function scheduleScrollTriggerRefresh(
  ScrollTrigger: ScrollTriggerModule["ScrollTrigger"],
  debounceMs = 60,
) {
  if (refreshDebounceTimerId !== null) {
    window.clearTimeout(refreshDebounceTimerId);
  }
  if (refreshRafId !== null) {
    window.cancelAnimationFrame(refreshRafId);
    refreshRafId = null;
  }

  const flush = () => {
    refreshDebounceTimerId = null;
    if (isIntroActiveInDom()) {
      if (!introRefreshBound) {
        introRefreshBound = true;
        onIntroDoneOnce(() => {
          introRefreshBound = false;
          scheduleScrollTriggerRefresh(ScrollTrigger, 40);
        });
      }
      return;
    }
    if (refreshRafId !== null) return;
    refreshRafId = window.requestAnimationFrame(() => {
      refreshRafId = null;
      if (ScrollTrigger.getAll().length > 0) {
        ScrollTrigger.refresh();
      }
    });
  };

  if (debounceMs <= 0) {
    flush();
  } else {
    refreshDebounceTimerId = window.setTimeout(flush, debounceMs);
  }

  if (!fontsRefreshBound && typeof document !== "undefined" && document.fonts) {
    fontsRefreshBound = true;
    if (document.fonts.status !== "loaded") {
      void document.fonts.ready.then(() => {
        scheduleScrollTriggerRefresh(ScrollTrigger, 40);
      });
    }
  }
}
