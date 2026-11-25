const ENTRANCE_DURATION_MS = 1400;

/**
 * Coordinates the one-shot CSS clip-path aperture reveal (`data-dither-reveal`)
 * when the banner enters the viewport.
 */
export function attachDitherReveal(
  container: HTMLDivElement,
  canvas: HTMLCanvasElement,
  onEnter: () => void,
): () => void {
  let hasEntered = false;
  let revealRaf1: number | null = null;
  let revealRaf2: number | null = null;
  let settleTimer: number | null = null;

  container.setAttribute("data-dither-reveal", "pending");

  const finalizeReveal = () => {
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    }
    canvas.removeEventListener("transitionend", onRevealTransitionEnd);
    container.setAttribute("data-dither-reveal", "settled");
  };

  const onRevealTransitionEnd = (e: TransitionEvent) => {
    if (e.target !== canvas || e.propertyName !== "clip-path") return;
    finalizeReveal();
  };

  const entryIo = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry?.isIntersecting || hasEntered) return;
      hasEntered = true;
      entryIo.disconnect();
      onEnter();

      // Double-rAF guarantees the pending clip-path frame commits without synchronous style flush.
      revealRaf1 = window.requestAnimationFrame(() => {
        revealRaf1 = null;
        revealRaf2 = window.requestAnimationFrame(() => {
          revealRaf2 = null;
          canvas.addEventListener("transitionend", onRevealTransitionEnd);
          container.setAttribute("data-dither-reveal", "revealing");
          settleTimer = window.setTimeout(
            finalizeReveal,
            ENTRANCE_DURATION_MS + 80,
          );
        });
      });
    },
    { rootMargin: "0px 0px -4% 0px", threshold: 0.05 },
  );
  entryIo.observe(container);

  return () => {
    entryIo.disconnect();
    canvas.removeEventListener("transitionend", onRevealTransitionEnd);
    if (revealRaf1 !== null) {
      window.cancelAnimationFrame(revealRaf1);
    }
    if (revealRaf2 !== null) {
      window.cancelAnimationFrame(revealRaf2);
    }
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
    }
    container.removeAttribute("data-dither-reveal");
  };
}

