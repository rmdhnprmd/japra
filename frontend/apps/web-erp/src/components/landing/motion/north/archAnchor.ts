import { getSeamArchEndY, scrollToTarget, syncScrollEngineImmediate } from "../scroll-control";
import { isScrollRestorePending } from "../scroll-restoration";

type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];

const ARCH_INITIAL_HASH_DELAY_MS = 180;

/**
 * Intercepts `#architecture` anchor clicks and initial-load `#architecture` hashes
 * so navigation lands directly at the revealed Architecture seam end offset.
 */
export function bindArchitectureAnchorNavigation(ScrollTrigger: ScrollTriggerClass): () => void {
  const handleArchAnchorClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest<HTMLAnchorElement>(
      'a[href="#architecture"], a[href="/#architecture"]',
    );
    if (!anchor || window.location.pathname !== "/") return;
    if (getSeamArchEndY() === null) return;

    event.preventDefault();
    event.stopPropagation();
    scrollToTarget("#architecture");
    if (window.location.hash !== "#architecture") {
      window.history.replaceState(null, "", "#architecture");
    }
  };

  document.addEventListener("click", handleArchAnchorClick, { capture: true });

  let hashTimerId: number | null = null;
  if (window.location.hash === "#architecture" && !isScrollRestorePending()) {
    hashTimerId = window.setTimeout(() => {
      ScrollTrigger.refresh();
      const endY = getSeamArchEndY();
      if (endY !== null) {
        window.scrollTo({ top: endY, behavior: "instant" as ScrollBehavior });
        syncScrollEngineImmediate(endY);
        ScrollTrigger.refresh();
      }
    }, ARCH_INITIAL_HASH_DELAY_MS);
  }

  return () => {
    if (hashTimerId !== null) window.clearTimeout(hashTimerId);
    document.removeEventListener("click", handleArchAnchorClick, { capture: true });
  };
}

