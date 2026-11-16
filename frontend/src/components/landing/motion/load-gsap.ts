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
let refreshRafId: number | null = null;
let fontsRefreshBound = false;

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

/** Coalesce ScrollTrigger.refresh() calls across independent islands into one rAF & font-ready pass. */
export function scheduleScrollTriggerRefresh(ScrollTrigger: ScrollTriggerModule["ScrollTrigger"]) {
  if (refreshRafId === null) {
    refreshRafId = requestAnimationFrame(() => {
      refreshRafId = null;
      if (ScrollTrigger.getAll().length > 0) {
        ScrollTrigger.refresh();
      }
    });
  }

  if (!fontsRefreshBound && document.fonts) {
    fontsRefreshBound = true;
    void document.fonts.ready.then(() => {
      if (ScrollTrigger.getAll().length > 0) {
        ScrollTrigger.refresh();
      }
    });
  }
}

